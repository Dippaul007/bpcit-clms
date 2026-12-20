import bcrypt from "bcryptjs";
import { AccountStatus, RoleName } from "@prisma/client";
import type {
  RegisterStudentInput,
  LoginInput,
  ChangePasswordInput,
} from "@bpcit-clms/shared";
import { prisma } from "../config/prisma";
import { env } from "../config/env";
import { ApiError } from "../utils/apiError";
import {
  generateRandomToken,
  hashToken,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../utils/jwt";
import { recordAuditLog } from "./audit.service";

const MAX_FAILED_LOGIN_ATTEMPTS = 5;
const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes
const REFRESH_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

export async function registerStudent(input: RegisterStudentInput, meta: RequestMeta) {
  const existingUser = await prisma.user.findUnique({ where: { email: input.email } });
  if (existingUser) {
    throw ApiError.conflict("An account with this email already exists");
  }

  const existingEnrollment = await prisma.studentProfile.findUnique({
    where: { enrollmentNumber: input.enrollmentNumber },
  });
  if (existingEnrollment) {
    throw ApiError.conflict("A student with this enrollment number is already registered");
  }

  const studentRole = await prisma.role.findUnique({
    where: { name: RoleName.STUDENT },
  });
  if (!studentRole) {
    throw new Error("STUDENT role is missing. Please run database seed.");
  }

  const passwordHash = await bcrypt.hash(input.password, 12);
  const year = new Date().getFullYear();

  const createdUser = await prisma.$transaction(async (tx) => {
    const count = await tx.studentProfile.count();
    const studentCode = `${env.INSTITUTION_CODE}-STU-${year}-${String(count + 1).padStart(4, "0")}`;

    const user = await tx.user.create({
      data: {
        email: input.email,
        passwordHash,
        fullName: input.fullName,
        phone: input.phone,
        status: AccountStatus.PENDING_APPROVAL,
        roleId: studentRole.id,
        studentProfile: {
          create: {
            studentCode,
            enrollmentNumber: input.enrollmentNumber,
            departmentId: input.departmentId,
            courseId: input.courseId,
            semesterId: input.semesterId,
            academicYear: input.academicYear,
            guardianPhone: input.guardianPhone,
            address: input.address,
          },
        },
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        status: true,
        studentProfile: {
          select: {
            studentCode: true,
            enrollmentNumber: true,
          },
        },
      },
    });

    return user;
  });

  await recordAuditLog({
    actorId: createdUser.id,
    action: "STUDENT_REGISTERED",
    entityType: "User",
    entityId: createdUser.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    details: { email: createdUser.email },
  });

  return createdUser;
}

export async function login(
  input: LoginInput & { role?: "SUPER_ADMIN" | "LIBRARIAN" | "STUDENT" },
  meta: RequestMeta
) {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
    include: {
      role: true,
      studentProfile: true,
      librarianProfile: true,
      facultyProfile: true,
    },
  });

  if (!user || user.deletedAt) {
    await recordAuditLog({
      action: "LOGIN_FAILED",
      entityType: "User",
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      details: { email: input.email, reason: "User not found" },
    });
    throw ApiError.unauthorized("Invalid email or password");
  }

  // Check brute-force lockout
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const minutesLeft = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60000);
    throw ApiError.locked(
      `Account temporarily locked due to multiple failed login attempts. Try again in ${minutesLeft} minute(s).`
    );
  }

  const isPasswordValid = await bcrypt.compare(input.password, user.passwordHash);
  if (!isPasswordValid) {
    const nextAttempts = user.failedLoginAttempts + 1;
    const shouldLock = nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS;

    await prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: nextAttempts,
        lockedUntil: shouldLock ? new Date(Date.now() + LOCKOUT_DURATION_MS) : null,
      },
    });

    await recordAuditLog({
      actorId: user.id,
      action: shouldLock ? "ACCOUNT_LOCKED" : "LOGIN_FAILED",
      entityType: "User",
      entityId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      details: { failedAttempts: nextAttempts },
    });

    throw ApiError.unauthorized("Invalid email or password");
  }

  // Account status enforcement
  if (user.status === AccountStatus.PENDING_APPROVAL) {
    throw ApiError.forbidden("Your registration is pending approval by BPCIT Library Administration.");
  }
  if (user.status === AccountStatus.SUSPENDED) {
    throw ApiError.forbidden("Your account has been suspended. Please contact the Chief Librarian.");
  }
  if (user.status === AccountStatus.DEACTIVATED) {
    throw ApiError.forbidden("Your account has been deactivated.");
  }

  // Enforce selected role verification on the backend
  if (input.role && user.role.name !== input.role) {
    const roleLabels: Record<string, string> = {
      SUPER_ADMIN: "Admin",
      LIBRARIAN: "Librarian",
      STUDENT: "Student",
    };
    const selectedLabel = roleLabels[input.role] ?? input.role;

    await recordAuditLog({
      actorId: user.id,
      action: "LOGIN_ROLE_MISMATCH",
      entityType: "User",
      entityId: user.id,
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      details: { selectedRole: input.role, actualRole: user.role.name },
    });

    throw ApiError.forbidden(
      `Role mismatch: this account is not registered as ${selectedLabel}. Please select the correct role and try again.`
    );
  }

  // Create session + rotate/issue JWT pair

  // Create session + rotate/issue JWT pair
  const rawRefreshPlaceholder = generateRandomToken(32);
  const session = await prisma.session.create({
    data: {
      userId: user.id,
      refreshTokenHash: hashToken(rawRefreshPlaceholder),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
    },
  });

  const accessToken = signAccessToken({
    sub: user.id,
    role: user.role.name,
    email: user.email,
  });

  const refreshToken = signRefreshToken({
    sub: user.id,
    sessionId: session.id,
  });

  await prisma.$transaction([
    prisma.session.update({
      where: { id: session.id },
      data: { refreshTokenHash: hashToken(refreshToken) },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
      },
    }),
  ]);

  await recordAuditLog({
    actorId: user.id,
    action: "LOGIN_SUCCESS",
    entityType: "Session",
    entityId: session.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return {
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      profilePhotoUrl: user.profilePhotoUrl,
      role: user.role.name,
      status: user.status,
      studentProfile: user.studentProfile,
      librarianProfile: user.librarianProfile,
      facultyProfile: user.facultyProfile,
    },
  };
}

export async function refreshSession(rawRefreshToken: string, meta: RequestMeta) {
  let decoded;
  try {
    decoded = verifyRefreshToken(rawRefreshToken);
  } catch {
    throw ApiError.unauthorized("Invalid or expired refresh token");
  }

  const tokenHash = hashToken(rawRefreshToken);
  const session = await prisma.session.findUnique({
    where: { id: decoded.sessionId },
    include: {
      user: { include: { role: true } },
    },
  });

  if (
    !session ||
    session.isRevoked ||
    session.expiresAt < new Date() ||
    session.refreshTokenHash !== tokenHash
  ) {
    throw ApiError.unauthorized("Session is invalid or has expired");
  }

  if (session.user.status !== AccountStatus.ACTIVE || session.user.deletedAt) {
    throw ApiError.forbidden("Account is not active");
  }

  // Rotate refresh token
  const newAccessToken = signAccessToken({
    sub: session.user.id,
    role: session.user.role.name,
    email: session.user.email,
  });

  const newRefreshToken = signRefreshToken({
    sub: session.user.id,
    sessionId: session.id,
  });

  await prisma.session.update({
    where: { id: session.id },
    data: {
      refreshTokenHash: hashToken(newRefreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
    },
  });

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
}

export async function logout(rawRefreshToken: string, actorId?: string) {
  const tokenHash = hashToken(rawRefreshToken);
  await prisma.session.updateMany({
    where: { refreshTokenHash: tokenHash, isRevoked: false },
    data: { isRevoked: true },
  });

  if (actorId) {
    await recordAuditLog({
      actorId,
      action: "LOGOUT",
      entityType: "Session",
    });
  }
}

export async function requestPasswordReset(email: string, meta: RequestMeta) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || user.deletedAt) {
    // Always return success to avoid email enumeration
    return { sent: true };
  }

  const rawToken = generateRandomToken(32);
  const tokenHash = hashToken(rawToken);

  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000), // 15 minutes
    },
  });

  await recordAuditLog({
    actorId: user.id,
    action: "PASSWORD_RESET_REQUESTED",
    entityType: "User",
    entityId: user.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  // In development, return token so you can test without SMTP configured
  return {
    sent: true,
    ...(env.NODE_ENV !== "production" ? { devResetToken: rawToken } : {}),
  };
}

export async function resetPassword(rawToken: string, newPassword: string, meta: RequestMeta) {
  const tokenHash = hashToken(rawToken);
  const record = await prisma.passwordResetToken.findUnique({
    where: { tokenHash },
  });

  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw ApiError.badRequest("Invalid or expired password reset token");
  }

  const passwordHash = await bcrypt.hash(newPassword, 12);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: record.userId },
      data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
    }),
    prisma.passwordResetToken.update({
      where: { id: record.id },
      data: { usedAt: new Date() },
    }),
    // Revoke all active sessions for security
    prisma.session.updateMany({
      where: { userId: record.userId, isRevoked: false },
      data: { isRevoked: true },
    }),
  ]);

  await recordAuditLog({
    actorId: record.userId,
    action: "PASSWORD_RESET_COMPLETED",
    entityType: "User",
    entityId: record.userId,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });
}

export async function changePassword(
  userId: string,
  input: ChangePasswordInput,
  meta: RequestMeta
) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw ApiError.notFound("User not found");
  }

  const valid = await bcrypt.compare(input.currentPassword, user.passwordHash);
  if (!valid) {
    throw ApiError.badRequest("Current password is incorrect");
  }

  const newHash = await bcrypt.hash(input.newPassword, 12);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: userId },
      data: { passwordHash: newHash },
    }),
    prisma.session.updateMany({
      where: { userId, isRevoked: false },
      data: { isRevoked: true },
    }),
  ]);

  await recordAuditLog({
    actorId: userId,
    action: "PASSWORD_CHANGED",
    entityType: "User",
    entityId: userId,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });
}

export async function getCurrentUserProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      phone: true,
      profilePhotoUrl: true,
      status: true,
      lastLoginAt: true,
      createdAt: true,
      role: { select: { name: true } },
      studentProfile: {
        include: {
          department: { select: { id: true, code: true, name: true } },
          course: { select: { id: true, code: true, name: true } },
          semester: { select: { id: true, number: true, name: true } },
        },
      },
      librarianProfile: {
        include: {
          branch: { select: { id: true, code: true, name: true } },
        },
      },
      facultyProfile: {
        include: {
          department: { select: { id: true, code: true, name: true } },
        },
      },
    },
  });

  if (!user) {
    throw ApiError.notFound("User not found");
  }

  return user;
}
