import { Router, Request, Response, NextFunction } from "express";
import { RoleName } from "@prisma/client";
import { prisma } from "../config/prisma";
import { authenticate, authorizeRoles } from "../middleware/auth";
import { runDueAndOverdueReminders } from "../services/reminder.service";

export const notificationRouter = Router();
notificationRouter.use(authenticate);

notificationRouter.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.user!.id },
      orderBy: { createdAt: "desc" },
      take: 30,
    });
    res.status(200).json({
      success: true,
      message: "Notifications retrieved",
      data: notifications,
    });
  } catch (err) {
    next(err);
  }
});

notificationRouter.patch("/:id/read", async (req: Request, res: Response, next: NextFunction) => {
  try {
    await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.user!.id },
      data: { isRead: true, readAt: new Date() },
    });
    res.status(200).json({ success: true, message: "Notification marked as read" });
  } catch (err) {
    next(err);
  }
});

notificationRouter.patch("/read-all", async (req: Request, res: Response, next: NextFunction) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.user!.id, isRead: false },
      data: { isRead: true, readAt: new Date() },
    });
    res.status(200).json({ success: true, message: "All notifications marked as read" });
  } catch (err) {
    next(err);
  }
});

/**
 * Manual trigger for due-soon & overdue email reminders (pass { dryRun: true } to preview).
 */
notificationRouter.post(
  "/run-reminders",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const dryRun = Boolean(req.body?.dryRun);
      const dueSoonDays =
        req.body?.dueSoonDays !== undefined ? Number(req.body.dueSoonDays) : undefined;
      const summary = await runDueAndOverdueReminders({ dueSoonDays, dryRun });
      res.status(200).json({
        success: true,
        message: dryRun ? "Reminder dry-run completed" : "Due-soon and overdue reminders processed",
        data: summary,
      });
    } catch (err) {
      next(err);
    }
  }
);
