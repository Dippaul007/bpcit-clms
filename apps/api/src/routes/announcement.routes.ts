import { Router, Request, Response, NextFunction } from "express";
import { RoleName } from "@prisma/client";
import { createAnnouncementSchema } from "@bpcit-clms/shared";
import { prisma } from "../config/prisma";
import { authenticate, authorizeRoles } from "../middleware/auth";
import { validateBody } from "../middleware/validate";

export const announcementRouter = Router();
announcementRouter.use(authenticate);

announcementRouter.get("/", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const items = await prisma.announcement.findMany({
      orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
      take: 20,
      include: { author: { select: { fullName: true } } },
    });
    res.status(200).json({ success: true, message: "Announcements retrieved", data: items });
  } catch (err) {
    next(err);
  }
});

announcementRouter.post(
  "/",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  validateBody(createAnnouncementSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const created = await prisma.announcement.create({
        data: {
          title: req.body.title,
          content: req.body.content,
          isPinned: req.body.isPinned,
          authorId: req.user!.id,
        },
      });
      res.status(201).json({ success: true, message: "Announcement published", data: created });
    } catch (err) {
      next(err);
    }
  }
);
