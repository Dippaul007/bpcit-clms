import crypto from "crypto";
import bcrypt from "bcryptjs";
import { AccountStatus, RoleName } from "@prisma/client";
import type {
  RegisterStudentInput,
  RegisterStaffInput,
  RegisterStaffRole,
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
import { generateStudentEnrollmentNumber } from "./idGenerator.service";
import {
  issueRegistrationOtp,
  refreshPendingRegistrationOtp,
  verifyAndConsumeRegistrationOtp,
  LIBRARIAN_REGISTRATION_PURPOSE,
  ADMIN_REGISTRATION_PURPOSE,
  OTP_EXPIRY_MINUTES,
  OTP_RESEND_COOLDOWN_SECONDS,
} from "./otp.service";
import { sendRegistrationOtpEmail, sendPasswordResetOtpEmail } from "./email.service";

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

  const passwordHash = await bcrypt.hash(input.password, 10);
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
            enrollmentNumber: input.enrollmentNumber ?? studentCode,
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

/**
 * Step 1 of OTP-verified student registration:
 * Validates input, stores a hashed pending registration OTP (never exposing OTP),
 * and sends a college-branded verification email.
 */
export async function initiateStudentRegistration(
  input: RegisterStudentInput,
  meta: RequestMeta
) {
  const email = input.email.trim().toLowerCase();
  const existingUser = await prisma.user.findUnique({ where: { email } });
  if (existingUser) {
    throw ApiError.conflict("An account with this email already exists");
  }

  const department = await prisma.department.findUnique({
    where: { id: input.departmentId },
  });
  if (!department) {
    throw ApiError.badRequest("Selected department was not found.");
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const admissionYear = input.admissionYear ?? new Date().getFullYear();
  const admissionSemester = input.admissionSemester ?? 1;
  const classRollNumber = input.classRollNumber?.trim() || "001";

  const generatedEnrollment =
    input.enrollmentNumber?.trim().toUpperCase() ||
    generateStudentEnrollmentNumber(
      department.code,
      admissionYear,
      admissionSemester,
      classRollNumber
    );

  const existingEnrollment = await prisma.studentProfile.findUnique({
    where: { enrollmentNumber: generatedEnrollment },
  });
  if (existingEnrollment) {
    throw ApiError.conflict(
      "A student with this enrollment number is already registered"
    );
  }

  const pendingData = {
    email,
    passwordHash,
    fullName: input.fullName.trim(),
    phone: input.phone?.trim() || null,
    departmentId: input.departmentId,
    departmentCode: department.code,
    courseId: input.courseId,
    semesterId: input.semesterId,
    academicYear: input.academicYear,
    admissionYear,
    admissionSemester,
    classRollNumber,
    enrollmentNumber: generatedEnrollment,
    guardianPhone: input.guardianPhone?.trim() || null,
    address: input.address?.trim() || null,
  };

  const { otp, expiresAt } = await issueRegistrationOtp({
    email,
    pendingData,
    ipAddress: meta.ipAddress,
  });

  await sendRegistrationOtpEmail({
    to: email,
    fullName: pendingData.fullName,
    otp,
    expiresInMinutes: OTP_EXPIRY_MINUTES,
  });

  await recordAuditLog({
    action: "REGISTRATION_OTP_SENT",
    entityType: "EmailOtpVerification",
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    details: { email, departmentCode: department.code },
  });

  return {
    email,
    otpRequired: true,
    expiresAt: expiresAt.toISOString(),
    resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
  };
}

/**
 * Step 2 of OTP-verified student registration:
 * Verifies the 6-digit OTP atomically, creates the student account,
 * assigns the permanent enrollment number and barcode value, and consumes the OTP.
 */
export async function verifyStudentRegistrationOtp(
  email: string,
  otp: string,
  meta: RequestMeta
) {
  const otpRecord = await verifyAndConsumeRegistrationOtp(email, otp);
  const pending = otpRecord.pendingData as {
    email: string;
    passwordHash: string;
    fullName: string;
    phone: string | null;
    departmentId: string;
    courseId: string;
    semesterId: string;
    academicYear: string;
    admissionYear: number;
    admissionSemester: number;
    classRollNumber: string;
    enrollmentNumber: string;
    guardianPhone: string | null;
    address: string | null;
  };

  if (!pending) {
    throw ApiError.badRequest("Registration payload missing. Please start registration again.");
  }

  const studentRole = await prisma.role.findUnique({
    where: { name: RoleName.STUDENT },
  });
  if (!studentRole) {
    throw new Error("STUDENT role is missing. Please run database seed.");
  }

  const year = new Date().getFullYear();

  const createdUser = await prisma.$transaction(async (tx) => {
    const count = await tx.studentProfile.count();
    const studentCode = `${env.INSTITUTION_CODE}-STU-${year}-${String(count + 1).padStart(4, "0")}`;

    return tx.user.create({
      data: {
        email: pending.email,
        passwordHash: pending.passwordHash,
        fullName: pending.fullName,
        phone: pending.phone,
        status: AccountStatus.PENDING_APPROVAL,
        roleId: studentRole.id,
        studentProfile: {
          create: {
            studentCode,
            enrollmentNumber: pending.enrollmentNumber,
            studentBarcodeValue: pending.enrollmentNumber,
            admissionYear: pending.admissionYear,
            admissionSemester: pending.admissionSemester,
            classRollNumber: pending.classRollNumber,
            isEmailVerified: true,
            departmentId: pending.departmentId,
            courseId: pending.courseId,
            semesterId: pending.semesterId,
            academicYear: pending.academicYear,
            guardianPhone: pending.guardianPhone,
            address: pending.address,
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
            studentBarcodeValue: true,
            admissionYear: true,
            admissionSemester: true,
            classRollNumber: true,
          },
        },
      },
    });
  });

  await recordAuditLog({
    actorId: createdUser.id,
    action: "STUDENT_REGISTERED_OTP_VERIFIED",
    entityType: "User",
    entityId: createdUser.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    details: {
      email: createdUser.email,
      enrollmentNumber: createdUser.studentProfile?.enrollmentNumber,
    },
  });

  return createdUser;
}

export async function resendStudentRegistrationOtp(email: string, meta: RequestMeta) {
  const { otp, expiresAt, fullName } = await refreshPendingRegistrationOtp(
    email,
    meta.ipAddress
  );

  await sendRegistrationOtpEmail({
    to: email.trim().toLowerCase(),
    fullName,
    otp,
    expiresInMinutes: OTP_EXPIRY_MINUTES,
  });

  return {
    email: email.trim().toLowerCase(),
    expiresAt: expiresAt.toISOString(),
    resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
  };
}

export async function login(input: LoginInput, meta: RequestMeta) {
  const rawIdentifier = (input.identifier || input.email || "").trim();
  const isEmail = rawIdentifier.includes("@");

  let user = null;
  if (isEmail) {
    user = await prisma.user.findUnique({
      where: { email: rawIdentifier.toLowerCase() },
      include: {
        role: true,
        studentProfile: true,
        librarianProfile: true,
        facultyProfile: true,
      },
    });
  } else {
    // Allow students to log in with their permanent library enrollment number
    const profile = await prisma.studentProfile.findUnique({
      where: { enrollmentNumber: rawIdentifier.toUpperCase() },
      include: {
        user: {
          include: {
            role: true,
            studentProfile: true,
            librarianProfile: true,
            facultyProfile: true,
          },
        },
      },
    });
    user = profile?.user ?? null;
  }

  if (!user || user.deletedAt) {
    await recordAuditLog({
      action: "LOGIN_FAILED",
      entityType: "User",
      ipAddress: meta.ipAddress,
      userAgent: meta.userAgent,
      details: { identifierType: isEmail ? "email" : "enrollmentNumber", reason: "User not found" },
    });
    throw ApiError.unauthorized("Invalid credentials");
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

    throw ApiError.unauthorized("Invalid credentials");
  }

  // Account status enforcement
  if (user.status === AccountStatus.PENDING_APPROVAL) {
    throw ApiError.forbidden("Your registration is pending approval by HETC Library Administration.");
  }
  if (user.status === AccountStatus.REJECTED) {
    throw ApiError.forbidden("Your registration request was rejected by HETC Library Administration.");
  }
  if (user.status === AccountStatus.SUSPENDED) {
    throw ApiError.forbidden("Your account has been suspended. Please contact the Chief Librarian.");
  }
  if (user.studentProfile?.isArchived) {
    throw ApiError.forbidden(
      "Your library account has been archived following final clearance. Please contact the HETC Central Library for historical records."
    );
  }
  if (user.status === AccountStatus.DEACTIVATED) {
    throw ApiError.forbidden("Your account has been deactivated.");
  }

  // Enforce selected role verification on the backend (ADMIN_PORTAL allows ADMIN or SUPER_ADMIN only; real role always comes from DB)
  const isRoleAllowed =
    !input.role ||
    (input.role === "ADMIN_PORTAL"
      ? user.role.name === RoleName.ADMIN || user.role.name === RoleName.SUPER_ADMIN
      : user.role.name === input.role);

  if (!isRoleAllowed && input.role) {
    const roleLabels: Record<string, string> = {
      SUPER_ADMIN: "Super Admin",
      ADMIN: "Admin",
      ADMIN_PORTAL: "Admin Portal",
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

const PASSWORD_RESET_OTP_EXPIRY_MINUTES = 15;

export async function requestPasswordReset(email: string, meta: RequestMeta) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (!user || user.deletedAt) {
    // Always return success to avoid email enumeration
    return {
      sent: true,
      expiresInMinutes: PASSWORD_RESET_OTP_EXPIRY_MINUTES,
      resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
    };
  }

  const otp = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
  const tokenHash = hashToken(`pwreset:${user.id}:${normalizedEmail}:${otp}`);

  // Invalidate any previous unused reset OTPs for this user
  await prisma.passwordResetToken.updateMany({
    where: { userId: user.id, usedAt: null },
    data: { usedAt: new Date() },
  });

  await prisma.passwordResetToken.create({
    data: {
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + PASSWORD_RESET_OTP_EXPIRY_MINUTES * 60 * 1000),
    },
  });

  await sendPasswordResetOtpEmail({
    to: user.email,
    fullName: user.fullName,
    otp,
    expiresInMinutes: PASSWORD_RESET_OTP_EXPIRY_MINUTES,
  });

  await recordAuditLog({
    actorId: user.id,
    action: "PASSWORD_RESET_OTP_SENT",
    entityType: "User",
    entityId: user.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
  });

  return {
    sent: true,
    expiresInMinutes: PASSWORD_RESET_OTP_EXPIRY_MINUTES,
    resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
  };
}

export async function resetPassword(
  input: { email?: string; otp?: string; token?: string; newPassword: string },
  meta: RequestMeta
) {
  let record: { id: string; userId: string; usedAt: Date | null; expiresAt: Date } | null = null;

  if (input.email && input.otp) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (!user || user.deletedAt) {
      throw ApiError.badRequest("Invalid or expired password reset OTP");
    }
    const tokenHash = hashToken(`pwreset:${user.id}:${normalizedEmail}:${input.otp.trim()}`);
    record = await prisma.passwordResetToken.findFirst({
      where: {
        userId: user.id,
        tokenHash,
        usedAt: null,
      },
    });
  } else if (input.token) {
    const tokenHash = hashToken(input.token);
    record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
    });
  }

  if (!record || record.usedAt || record.expiresAt < new Date()) {
    throw ApiError.badRequest("Invalid or expired password reset OTP");
  }

  const passwordHash = await bcrypt.hash(input.newPassword, 10);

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

  const newHash = await bcrypt.hash(input.newPassword, 10);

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

function staffOtpPurpose(role: RegisterStaffRole): string {
  return role === "ADMIN" ? ADMIN_REGISTRATION_PURPOSE : LIBRARIAN_REGISTRATION_PURPOSE;
}

/**
 * Step 1 (Admin / Librarian registration): validates details and sends 6-digit email OTP.
 * Account is NOT created until email OTP is verified.
 */
export async function initiateStaffRegistration(input: RegisterStaffInput, meta: RequestMeta) {
  const normalizedEmail = input.email.trim().toLowerCase();

  const existingEmail = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existingEmail) {
    throw ApiError.conflict("An account with this email already exists.");
  }

  const passwordHash = await bcrypt.hash(input.password, 10);
  const purpose = staffOtpPurpose(input.role);

  const pendingPayload = {
    fullName: input.fullName.trim(),
    email: normalizedEmail,
    passwordHash,
    phone: input.phone.trim(),
    role: input.role,
    designation: input.designation?.trim() || (input.role === "LIBRARIAN" ? "Librarian" : "Admin"),
  };

  const { otp, expiresAt } = await issueRegistrationOtp({
    email: normalizedEmail,
    pendingData: pendingPayload,
    ipAddress: meta.ipAddress,
    purpose,
  });

  await sendRegistrationOtpEmail({
    to: normalizedEmail,
    fullName: pendingPayload.fullName,
    otp,
    expiresInMinutes: OTP_EXPIRY_MINUTES,
  });

  await recordAuditLog({
    action: `${input.role}_REGISTRATION_OTP_SENT`,
    entityType: "EmailOtpVerification",
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    details: { email: normalizedEmail, role: input.role },
  });

  return {
    email: normalizedEmail,
    role: input.role,
    otpRequired: true,
    expiresAt,
    expiresInMinutes: OTP_EXPIRY_MINUTES,
    resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
  };
}

/**
 * Step 2 (Admin / Librarian registration): verifies email OTP and creates account in PENDING_APPROVAL.
 * Admin requires Super Admin approval; Librarian requires Admin or Super Admin approval.
 */
export async function verifyStaffRegistrationOtp(
  email: string,
  otp: string,
  role: RegisterStaffRole,
  meta: RequestMeta
) {
  const normalizedEmail = email.trim().toLowerCase();
  const purpose = staffOtpPurpose(role);

  const otpRecord = await verifyAndConsumeRegistrationOtp(normalizedEmail, otp, purpose);
  const pending = otpRecord.pendingData as {
    fullName: string;
    email: string;
    passwordHash: string;
    phone: string;
    role: RegisterStaffRole;
    designation: string;
  };

  const existingEmail = await prisma.user.findUnique({ where: { email: pending.email } });
  if (existingEmail) {
    throw ApiError.conflict("An account with this email already exists.");
  }

  const targetRoleName = pending.role === "ADMIN" ? RoleName.ADMIN : RoleName.LIBRARIAN;
  const dbRole = await prisma.role.upsert({
    where: { name: targetRoleName },
    update: {},
    create: {
      name: targetRoleName,
      description:
        targetRoleName === RoleName.ADMIN
          ? "Library Administrator (approved by Super Admin)"
          : "Library Staff",
    },
  });

  const createdUser = await prisma.$transaction(async (tx) => {
    let librarianCreate:
      | {
          create: {
            employeeCode: string;
            designation: string;
            branchId: string;
            canManageBooks: boolean;
            canCollectFines: boolean;
            canWaiveFines: boolean;
          };
        }
      | undefined;

    if (targetRoleName === RoleName.LIBRARIAN) {
      let branch = await tx.libraryBranch.findFirst({ orderBy: { createdAt: "asc" } });
      if (!branch) {
        branch = await tx.libraryBranch.create({
          data: { code: "CENTRAL", name: "HETC Central Library" },
        });
      }
      const libCount = await tx.librarianProfile.count();
      const employeeCode = `${env.INSTITUTION_CODE}-LIB-${String(libCount + 1).padStart(3, "0")}`;
      // Prevent self-assigning Chief Librarian during public registration
      const safeDesignation =
        pending.designation && !/chief/i.test(pending.designation)
          ? pending.designation
          : "Librarian";

      librarianCreate = {
        create: {
          employeeCode,
          designation: safeDesignation,
          branchId: branch.id,
          canManageBooks: true,
          canCollectFines: true,
          canWaiveFines: false,
        },
      };
    }

    return tx.user.create({
      data: {
        email: pending.email,
        passwordHash: pending.passwordHash,
        fullName: pending.fullName,
        phone: pending.phone,
        status: AccountStatus.PENDING_APPROVAL,
        roleId: dbRole.id,
        ...(librarianCreate ? { librarianProfile: librarianCreate } : {}),
      },
      select: {
        id: true,
        email: true,
        fullName: true,
        status: true,
        role: { select: { name: true } },
        librarianProfile: {
          select: { employeeCode: true, designation: true },
        },
      },
    });
  });

  await recordAuditLog({
    actorId: createdUser.id,
    action: `${pending.role}_REGISTERED_EMAIL_VERIFIED`,
    entityType: "User",
    entityId: createdUser.id,
    ipAddress: meta.ipAddress,
    userAgent: meta.userAgent,
    details: { role: pending.role },
  });

  return createdUser;
}

export async function resendStaffRegistrationOtp(
  email: string,
  role: RegisterStaffRole,
  meta: RequestMeta
) {
  const normalizedEmail = email.trim().toLowerCase();
  const purpose = staffOtpPurpose(role);
  const { otp, expiresAt, fullName } = await refreshPendingRegistrationOtp(
    normalizedEmail,
    meta.ipAddress,
    purpose
  );

  await sendRegistrationOtpEmail({
    to: normalizedEmail,
    fullName,
    otp,
    expiresInMinutes: OTP_EXPIRY_MINUTES,
  });

  return {
    email: normalizedEmail,
    role,
    expiresAt,
    expiresInMinutes: OTP_EXPIRY_MINUTES,
    resendCooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
  };
}
