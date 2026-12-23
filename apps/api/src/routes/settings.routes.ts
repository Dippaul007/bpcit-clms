import { Router, Request, Response, NextFunction } from "express";
import { RoleName } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../config/prisma";
import { authenticate, authorizeRoles } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { recordAuditLog } from "../services/audit.service";

export const settingsRouter = Router();
settingsRouter.use(authenticate, authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN));

settingsRouter.get("/", async (_req: Request, res: Response, next: NextFunction) => {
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
});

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

const holidaySchema = z.object({
  date: z.string().min(1),
  name: z.string().min(2),
  description: z.string().optional(),
});

settingsRouter.post(
  "/holidays",
  validateBody(holidaySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const holiday = await prisma.holiday.create({
        data: {
          date: new Date(req.body.date),
          name: req.body.name,
          description: req.body.description,
        },
      });
      res.status(201).json({ success: true, message: "Holiday added", data: holiday });
    } catch (err) {
      next(err);
    }
  }
);
