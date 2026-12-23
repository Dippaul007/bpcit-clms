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

// List all users (Super Admin & Librarian)
userRouter.get(
  "/",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.LIBRARIAN),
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
                ],
              }
            : {}),
        },
        take: 50,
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
        },
      });
      res.status(200).json({ success: true, message: "Users retrieved", data: users });
    } catch (err) {
      next(err);
    }
  }
);

userRouter.get(
  "/pending",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.LIBRARIAN),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const pendingUsers = await prisma.user.findMany({
        where: { status: AccountStatus.PENDING_APPROVAL, deletedAt: null },
        select: {
          id: true,
          email: true,
          fullName: true,
          phone: true,
          createdAt: true,
          studentProfile: {
            include: {
              department: { select: { code: true, name: true } },
              course: { select: { code: true, name: true } },
              semester: { select: { number: true, name: true } },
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
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.LIBRARIAN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const targetUser = await prisma.user.findUnique({
        where: { id: req.params.id },
        include: { studentProfile: true },
      });

      if (!targetUser || targetUser.deletedAt) {
        throw ApiError.notFound("User not found");
      }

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
      });

      res.status(200).json({
        success: true,
        message: `Account for ${targetUser.fullName} has been approved`,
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
  authorizeRoles(RoleName.SUPER_ADMIN),
  validateBody(updateStatusSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const targetUser = await prisma.user.findUnique({ where: { id: req.params.id } });
      if (!targetUser || targetUser.deletedAt) {
        throw ApiError.notFound("User not found");
      }

      if (targetUser.id === req.user!.id) {
        throw ApiError.badRequest("You cannot change your own account status");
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

// Super Admin: securely set/reset a user's password (never returns plaintext/hash)
userRouter.patch(
  "/:id/reset-password",
  authorizeRoles(RoleName.SUPER_ADMIN),
  validateBody(adminResetPasswordSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const targetUser = await prisma.user.findUnique({ where: { id: req.params.id } });
      if (!targetUser || targetUser.deletedAt) {
        throw ApiError.notFound("User not found");
      }

      const passwordHash = await bcrypt.hash(req.body.newPassword, 12);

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
