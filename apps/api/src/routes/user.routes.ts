import { Router, Request, Response, NextFunction } from "express";
import { AccountStatus, RoleName } from "@prisma/client";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { passwordRule } from "@bpcit-clms/shared";
import { prisma } from "../config/prisma";
import { authenticate, authorizeRoles } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { ApiError } from "../utils/apiError";
import { recordAuditLog } from "../services/audit.service";

export const userRouter = Router();
userRouter.use(authenticate);

async function isChiefLibrarian(userId: string): Promise<boolean> {
  const profile = await prisma.librarianProfile.findUnique({
    where: { userId },
    select: { designation: true },
  });
  return Boolean(profile?.designation && /chief/i.test(profile.designation));
}

async function assertCanManageRegistration(
  actor: { id: string; role: RoleName },
  targetRole: RoleName,
  action: "approve" | "reject"
): Promise<void> {
  if (targetRole === RoleName.SUPER_ADMIN) {
    throw ApiError.forbidden("Super Admin accounts cannot be modified through registration approval.");
  }

  if (targetRole === RoleName.ADMIN) {
    if (actor.role !== RoleName.SUPER_ADMIN) {
      throw ApiError.forbidden(`Only a Super Admin can ${action} Admin registrations.`);
    }
    return;
  }

  if (targetRole === RoleName.LIBRARIAN) {
    if (actor.role !== RoleName.SUPER_ADMIN && actor.role !== RoleName.ADMIN) {
      throw ApiError.forbidden(
        `Only an Admin or Super Admin can ${action} Librarian registrations. Chief Librarians and normal Librarians cannot.`
      );
    }
    return;
  }

  // STUDENT / FACULTY
  if (actor.role === RoleName.SUPER_ADMIN || actor.role === RoleName.ADMIN) {
    return;
  }

  if (actor.role === RoleName.LIBRARIAN) {
    const chief = await isChiefLibrarian(actor.id);
    if (!chief) {
      throw ApiError.forbidden(
        `Normal Librarians cannot ${action} student registrations. Only the Chief Librarian, Admin, or Super Admin can.`
      );
    }
    return;
  }

  throw ApiError.forbidden("You do not have permission to manage registrations.");
}

// List all users (Super Admin, Admin & Librarian)
userRouter.get(
  "/",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN, RoleName.LIBRARIAN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const q = (req.query.q as string | undefined)?.trim();
      const users = await prisma.user.findMany({
        where: {
          deletedAt: null,
          ...(q
            ? {
                OR: [
                  { fullName: { contains: q, mode: "insensitive" } },
                  { email: { contains: q, mode: "insensitive" } },
                  { studentProfile: { studentCode: { contains: q, mode: "insensitive" } } },
                  { studentProfile: { enrollmentNumber: { contains: q, mode: "insensitive" } } },
                  { librarianProfile: { employeeCode: { contains: q, mode: "insensitive" } } },
                ],
              }
            : {}),
        },
        take: 100,
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          status: true,
          lastLoginAt: true,
          createdAt: true,
          role: { select: { name: true } },
          studentProfile: {
            select: {
              studentCode: true,
              enrollmentNumber: true,
              admissionYear: true,
              classRollNumber: true,
              department: { select: { code: true, name: true } },
            },
          },
          librarianProfile: {
            select: {
              employeeCode: true,
              designation: true,
            },
          },
        },
      });
      res.status(200).json({ success: true, message: "Users retrieved", data: users });
    } catch (err) {
      next(err);
    }
  }
);

// List pending registration requests strictly scoped by approver authority
userRouter.get(
  "/pending",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN, RoleName.LIBRARIAN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      let allowedRoles: RoleName[];

      if (req.user!.role === RoleName.SUPER_ADMIN) {
        allowedRoles = [RoleName.ADMIN, RoleName.LIBRARIAN, RoleName.STUDENT, RoleName.FACULTY];
      } else if (req.user!.role === RoleName.ADMIN) {
        allowedRoles = [RoleName.LIBRARIAN, RoleName.STUDENT, RoleName.FACULTY];
      } else {
        const chief = await isChiefLibrarian(req.user!.id);
        if (!chief) {
          throw ApiError.forbidden(
            "Normal Librarians do not have access to registration approvals."
          );
        }
        allowedRoles = [RoleName.STUDENT, RoleName.FACULTY];
      }

      const pendingUsers = await prisma.user.findMany({
        where: {
          status: AccountStatus.PENDING_APPROVAL,
          deletedAt: null,
          role: { name: { in: allowedRoles } },
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          createdAt: true,
          role: { select: { name: true } },
          studentProfile: {
            include: {
              department: { select: { code: true, name: true } },
              course: { select: { code: true, name: true } },
              semester: { select: { number: true, name: true } },
            },
          },
          librarianProfile: {
            select: {
              employeeCode: true,
              designation: true,
            },
          },
        },
        orderBy: { createdAt: "asc" },
      });

      res.status(200).json({
        success: true,
        message: "Pending registrations retrieved",
        data: pendingUsers,
      });
    } catch (err) {
      next(err);
    }
  }
);

userRouter.patch(
  "/:id/approve",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN, RoleName.LIBRARIAN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const targetUser = await prisma.user.findUnique({
        where: { id: req.params.id },
        include: { role: true, studentProfile: true },
      });

      if (!targetUser || targetUser.deletedAt) {
        throw ApiError.notFound("User not found");
      }

      await assertCanManageRegistration(req.user!, targetUser.role.name, "approve");

      if (targetUser.status !== AccountStatus.PENDING_APPROVAL) {
        throw ApiError.badRequest("User is not pending approval");
      }

      await prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: targetUser.id },
          data: { status: AccountStatus.ACTIVE },
        });
        if (targetUser.studentProfile) {
          await tx.studentProfile.update({
            where: { userId: targetUser.id },
            data: { approvedById: req.user!.id, approvedAt: new Date() },
          });
        }
      });

      await recordAuditLog({
        actorId: req.user!.id,
        action: "USER_APPROVED",
        entityType: "User",
        entityId: targetUser.id,
        ipAddress: req.ip,
        details: { targetRole: targetUser.role.name },
      });

      res.status(200).json({
        success: true,
        message: `Account for ${targetUser.fullName} (${targetUser.role.name}) has been approved`,
      });
    } catch (err) {
      next(err);
    }
  }
);

const rejectSchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

userRouter.patch(
  "/:id/reject",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN, RoleName.LIBRARIAN),
  validateBody(rejectSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const targetUser = await prisma.user.findUnique({
        where: { id: req.params.id },
        include: { role: true },
      });

      if (!targetUser || targetUser.deletedAt) {
        throw ApiError.notFound("User not found");
      }

      await assertCanManageRegistration(req.user!, targetUser.role.name, "reject");

      if (targetUser.status !== AccountStatus.PENDING_APPROVAL) {
        throw ApiError.badRequest("User is not pending approval");
      }

      await prisma.$transaction([
        prisma.user.update({
          where: { id: targetUser.id },
          data: { status: AccountStatus.REJECTED },
        }),
        prisma.session.updateMany({
          where: { userId: targetUser.id, isRevoked: false },
          data: { isRevoked: true },
        }),
      ]);

      await recordAuditLog({
        actorId: req.user!.id,
        action: "USER_REJECTED",
        entityType: "User",
        entityId: targetUser.id,
        ipAddress: req.ip,
        details: { targetRole: targetUser.role.name, reason: req.body.reason || null },
      });

      res.status(200).json({
        success: true,
        message: `Registration for ${targetUser.fullName} (${targetUser.role.name}) has been rejected`,
      });
    } catch (err) {
      next(err);
    }
  }
);

const updateStatusSchema = z.object({
  status: z.enum([AccountStatus.ACTIVE, AccountStatus.SUSPENDED, AccountStatus.DEACTIVATED]),
});

userRouter.patch(
  "/:id/status",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN),
  validateBody(updateStatusSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const targetUser = await prisma.user.findUnique({
        where: { id: req.params.id },
        include: { role: true },
      });
      if (!targetUser || targetUser.deletedAt) {
        throw ApiError.notFound("User not found");
      }

      if (targetUser.id === req.user!.id) {
        throw ApiError.badRequest("You cannot change your own account status");
      }

      // Mandatory Super Admin protection
      if (targetUser.role.name === RoleName.SUPER_ADMIN && req.user!.role !== RoleName.SUPER_ADMIN) {
        throw ApiError.forbidden(
          "Admins cannot suspend, deactivate, or modify a Super Admin account."
        );
      }

      const newStatus = req.body.status as AccountStatus;

      await prisma.$transaction([
        prisma.user.update({
          where: { id: targetUser.id },
          data: { status: newStatus },
        }),
        ...(newStatus !== AccountStatus.ACTIVE
          ? [
              prisma.session.updateMany({
                where: { userId: targetUser.id, isRevoked: false },
                data: { isRevoked: true },
              }),
            ]
          : []),
      ]);

      await recordAuditLog({
        actorId: req.user!.id,
        action: `USER_STATUS_${newStatus}`,
        entityType: "User",
        entityId: targetUser.id,
        ipAddress: req.ip,
        details: { targetRole: targetUser.role.name },
      });

      res.status(200).json({
        success: true,
        message: `User status updated to ${newStatus}`,
      });
    } catch (err) {
      next(err);
    }
  }
);

const adminResetPasswordSchema = z.object({
  newPassword: passwordRule,
});

// Super Admin & Admin: securely set/reset a user's password (Admins cannot reset Super Admin)
userRouter.patch(
  "/:id/reset-password",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN),
  validateBody(adminResetPasswordSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const targetUser = await prisma.user.findUnique({
        where: { id: req.params.id },
        include: { role: true },
      });
      if (!targetUser || targetUser.deletedAt) {
        throw ApiError.notFound("User not found");
      }

      if (targetUser.role.name === RoleName.SUPER_ADMIN && req.user!.role !== RoleName.SUPER_ADMIN) {
        throw ApiError.forbidden("Admins cannot change a Super Admin account password.");
      }

      const passwordHash = await bcrypt.hash(req.body.newPassword, 10);

      await prisma.$transaction([
        prisma.user.update({
          where: { id: targetUser.id },
          data: { passwordHash, failedLoginAttempts: 0, lockedUntil: null },
        }),
        prisma.session.updateMany({
          where: { userId: targetUser.id, isRevoked: false },
          data: { isRevoked: true },
        }),
      ]);

      await recordAuditLog({
        actorId: req.user!.id,
        action: "ADMIN_PASSWORD_RESET",
        entityType: "User",
        entityId: targetUser.id,
        ipAddress: req.ip,
      });

      res.status(200).json({
        success: true,
        message: `Password updated for ${targetUser.fullName}. Existing sessions were revoked.`,
      });
    } catch (err) {
      next(err);
    }
  }
);
