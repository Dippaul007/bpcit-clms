import { Router, Request, Response, NextFunction } from "express";
import { prisma } from "../config/prisma";
import { authenticate } from "../middleware/auth";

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
