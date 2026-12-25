import { Router, Request, Response, NextFunction } from "express";
import { AccountStatus, NotificationChannel, NotificationType, RoleName } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { authenticate, authorizeRoles } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { recordAuditLog } from "../services/audit.service";
import { isSmtpConfigured, sendHolidayAnnouncementEmail } from "../services/email.service";
import { ApiError } from "../utils/apiError";

export const settingsRouter = Router();
settingsRouter.use(authenticate);

async function isChiefLibrarian(userId: string): Promise<boolean> {
  const profile = await prisma.librarianProfile.findUnique({
    where: { userId },
    select: { designation: true },
  });
  return Boolean(profile?.designation && /chief/i.test(profile.designation));
}

settingsRouter.get(
  "/",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const [settings, holidays, auditLogs] = await Promise.all([
        prisma.systemSetting.findMany({ orderBy: { key: "asc" } }),
        prisma.holiday.findMany({ orderBy: { date: "asc" } }),
        prisma.auditLog.findMany({
          take: 50,
          orderBy: { createdAt: "desc" },
          include: { actor: { select: { fullName: true, email: true } } },
        }),
      ]);

      res.status(200).json({
        success: true,
        message: "System settings retrieved",
        data: { settings, holidays, auditLogs },
      });
    } catch (err) {
      next(err);
    }
  }
);

const updateSettingsSchema = z.object({
  settings: z.array(
    z.object({
      key: z.string().min(1),
      value: z.string().min(1),
    })
  ),
});

settingsRouter.put(
  "/",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN),
  validateBody(updateSettingsSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      await prisma.$transaction(
        req.body.settings.map((s: { key: string; value: string }) =>
          prisma.systemSetting.upsert({
            where: { key: s.key },
            update: { value: s.value },
            create: { key: s.key, value: s.value },
          })
        )
      );

      await recordAuditLog({
        actorId: req.user!.id,
        action: "SYSTEM_SETTINGS_UPDATED",
        entityType: "SystemSetting",
        details: { keys: req.body.settings.map((s: { key: string }) => s.key) },
      });

      res.status(200).json({ success: true, message: "Library policies updated" });
    } catch (err) {
      next(err);
    }
  }
);

// Public-to-staff holiday list so Librarian & Admin portals can view saved holidays
settingsRouter.get(
  "/holidays",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN, RoleName.LIBRARIAN),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const holidays = await prisma.holiday.findMany({ orderBy: { date: "asc" } });
      res.status(200).json({
        success: true,
        message: "Holidays retrieved",
        data: holidays,
      });
    } catch (err) {
      next(err);
    }
  }
);

const holidaySchema = z.object({
  date: z.string().min(1),
  name: z.string().min(2),
  description: z.string().optional(),
});

async function broadcastHolidayNotice(params: {
  actorId: string;
  holidayName: string;
  holidayDate: Date;
  description?: string | null;
}) {
  const dateLabel = params.holidayDate.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Kolkata",
  });
  const title = `Library Closed: ${params.holidayName}`;
  const noteSuffix = params.description?.trim() ? ` ${params.description.trim()}` : "";
  const content = `The HETC Central Library will remain closed on ${dateLabel} for ${params.holidayName}.${noteSuffix} Any book due date falling on this day is automatically extended to the next working day.`;
  const expiresAt = new Date(params.holidayDate.getTime() + 2 * 24 * 60 * 60 * 1000);

  // 1. Pinned announcement visible on Student & Librarian dashboards immediately
  await prisma.announcement.create({
    data: {
      title,
      content,
      authorId: params.actorId,
      isPinned: true,
      expiresAt,
    },
  });

  // 2. Fetch all ACTIVE Students, Librarians, and Faculty
  const recipients = await prisma.user.findMany({
    where: {
      status: AccountStatus.ACTIVE,
      deletedAt: null,
      role: {
        name: { in: [RoleName.STUDENT, RoleName.LIBRARIAN, RoleName.FACULTY] },
      },
    },
    select: { id: true, email: true, fullName: true },
  });

  if (recipients.length === 0) return;

  // 3. In-app notification for all active Students, Librarians, and Faculty
  await prisma.notification.createMany({
    data: recipients.map((user) => ({
      userId: user.id,
      type: NotificationType.ANNOUNCEMENT,
      channel: NotificationChannel.IN_APP,
      title,
      message: content,
      deliveredAt: new Date(),
    })),
  });

  // 4. Fire-and-forget Gmail/email push via Brevo HTTPS API (non-blocking, fault-tolerant)
  if (!isSmtpConfigured()) {
    console.warn("[holidays] Email provider not configured; only in-app/dashboard notice posted.");
    return;
  }

  void (async () => {
    let sent = 0;
    let failed = 0;
    for (const user of recipients) {
      if (!user.email) continue;
      try {
        await sendHolidayAnnouncementEmail({
          to: user.email,
          fullName: user.fullName,
          holidayName: params.holidayName,
          holidayDate: params.holidayDate,
          description: params.description,
        });
        await prisma.notification.create({
          data: {
            userId: user.id,
            type: NotificationType.ANNOUNCEMENT,
            channel: NotificationChannel.EMAIL,
            title,
            message: content,
            deliveredAt: new Date(),
          },
        });
        sent += 1;
      } catch (err) {
        failed += 1;
        console.warn(`[holidays] Email failed for ${user.email}:`, err);
      }
    }
    console.log(`[holidays] Broadcast "${params.holidayName}": emailed=${sent}, failed=${failed}`);
  })();
}

settingsRouter.post(
  "/holidays",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN),
  validateBody(holidaySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const holidayDate = new Date(req.body.date);
      const holiday = await prisma.holiday.upsert({
        where: { date: holidayDate },
        update: {
          name: req.body.name,
          description: req.body.description,
        },
        create: {
          date: holidayDate,
          name: req.body.name,
          description: req.body.description,
        },
      });

      try {
        await broadcastHolidayNotice({
          actorId: req.user!.id,
          holidayName: holiday.name,
          holidayDate: holiday.date,
          description: holiday.description,
        });
      } catch (notifyErr) {
        console.warn("[holidays] Notification broadcast error:", notifyErr);
      }

      await recordAuditLog({
        actorId: req.user!.id,
        action: "HOLIDAY_ANNOUNCED",
        entityType: "Holiday",
        details: { id: holiday.id, name: holiday.name, date: holiday.date.toISOString() },
      });

      res.status(201).json({
        success: true,
        message: "Holiday added and announced to students & librarians",
        data: holiday,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Delete holiday: restricted strictly to SUPER_ADMIN, ADMIN, and Chief Librarian
settingsRouter.delete(
  "/holidays/:id",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN, RoleName.LIBRARIAN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (req.user!.role === RoleName.LIBRARIAN) {
        const chief = await isChiefLibrarian(req.user!.id);
        if (!chief) {
          throw ApiError.forbidden(
            "Only Admins, Super Admins, and the Chief Librarian can delete holidays."
          );
        }
      }

      const existing = await prisma.holiday.findUnique({ where: { id: req.params.id } });
      if (!existing) {
        throw ApiError.notFound("Holiday not found or already deleted.");
      }

      await prisma.holiday.delete({ where: { id: existing.id } });

      // Clean up matching auto-created holiday announcement so cancelled holidays disappear from dashboards
      try {
        await prisma.announcement.deleteMany({
          where: { title: `Library Closed: ${existing.name}` },
        });
      } catch (cleanupErr) {
        console.warn("[holidays] Announcement cleanup skipped:", cleanupErr);
      }

      await recordAuditLog({
        actorId: req.user!.id,
        action: "HOLIDAY_DELETED",
        entityType: "Holiday",
        details: { id: existing.id, name: existing.name, date: existing.date.toISOString() },
      });

      res.status(200).json({
        success: true,
        message: `Holiday "${existing.name}" deleted`,
      });
    } catch (err) {
      next(err);
    }
  }
);
