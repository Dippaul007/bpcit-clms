import { Router, Request, Response, NextFunction } from "express";
import { RoleName } from "@prisma/client";
import { authenticate, authorizeRoles } from "../middleware/auth";
import * as analyticsService from "../services/analytics.service";

export const analyticsRouter = Router();
analyticsRouter.use(authenticate, authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN));

analyticsRouter.get("/overview", async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const data = await analyticsService.getAnalyticsOverview();
    res.status(200).json({ success: true, message: "Analytics retrieved", data });
  } catch (err) {
    next(err);
  }
});

analyticsRouter.get("/export", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const format = (req.query.format as string) || "csv";
    if (!["csv", "xlsx", "pdf"].includes(format)) {
      res.status(400).json({ success: false, message: "Unsupported format. Use csv, xlsx, or pdf." });
      return;
    }

    const buffer = await analyticsService.generateInventoryReport(
      format as "csv" | "xlsx" | "pdf"
    );

    const mimeMap = {
      csv: "text/csv",
      xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      pdf: "application/pdf",
    } as const;

    res.setHeader("Content-Type", mimeMap[format as keyof typeof mimeMap]);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="bpcit-library-inventory.${format}"`
    );
    res.send(buffer);
  } catch (err) {
    next(err);
  }
});
