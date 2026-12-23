import { Router, Request, Response, NextFunction } from "express";
import { RoleName } from "@prisma/client";
import {
  completeClearanceSchema,
  reactivateStudentSchema,
  updateClearanceSchema,
} from "@bpcit-clms/shared";
import { prisma } from "../config/prisma";
import { authenticate, authorizeRoles } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { ApiError } from "../utils/apiError";
import * as clearanceService from "../services/clearance.service";
import * as archiveService from "../services/clearanceArchive.service";

export const clearanceRouter = Router();
clearanceRouter.use(authenticate);

// Student self-view of their own clearance status only
clearanceRouter.get(
  "/me",
  authorizeRoles(RoleName.STUDENT),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await clearanceService.getMyClearanceStatus(req.user!.id);
      res.status(200).json({
        success: true,
        message: "Clearance status retrieved",
        data,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Clearance & Archive dashboard metrics (Admin & Librarian)
clearanceRouter.get(
  "/dashboard",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN, RoleName.LIBRARIAN),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await clearanceService.getClearanceDashboard();
      res.status(200).json({
        success: true,
        message: "Clearance dashboard retrieved",
        data,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Search active students (or archived students via includeArchived=true)
clearanceRouter.get(
  "/students",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN, RoleName.LIBRARIAN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await clearanceService.searchStudentsForClearance({
        q: req.query.q as string | undefined,
        departmentId: req.query.departmentId as string | undefined,
        admissionYear: req.query.admissionYear ? Number(req.query.admissionYear) : undefined,
        classRollNumber: req.query.classRollNumber as string | undefined,
        passingOutYear: req.query.passingOutYear ? Number(req.query.passingOutYear) : undefined,
        includeArchived: req.query.includeArchived === "true",
        page: req.query.page ? Number(req.query.page) : 1,
        limit: req.query.limit ? Number(req.query.limit) : 15,
      });
      res.status(200).json({
        success: true,
        message: "Students retrieved for clearance review",
        data: result.items,
        meta: result.meta,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Check live clearance eligibility for a student
clearanceRouter.get(
  "/eligibility/:studentId",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN, RoleName.LIBRARIAN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await clearanceService.checkStudentClearanceEligibility(
        req.params.studentId
      );
      res.status(200).json({
        success: true,
        message: "Student clearance eligibility checked",
        data,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Complete final clearance & archive student + update year-wise Excel archive
clearanceRouter.post(
  "/complete",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN, RoleName.LIBRARIAN),
  validateBody(completeClearanceSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (req.body.allowException && req.user!.role !== RoleName.SUPER_ADMIN && req.user!.role !== RoleName.ADMIN) {
        throw ApiError.forbidden("Only an Admin can approve exception clearance.");
      }
      const actorUser = await prisma.user.findUnique({
        where: { id: req.user!.id },
        select: { id: true, fullName: true },
      });
      const result = await clearanceService.completeStudentClearance(req.body, {
        id: req.user!.id,
        fullName: actorUser?.fullName || "Authorized Staff",
        role: req.user!.role,
      });
      res.status(201).json({
        success: true,
        message: "Final library clearance completed and student archived.",
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Authorized correction of clearance record (Admin only)
clearanceRouter.patch(
  "/records/:clearanceId",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN),
  validateBody(updateClearanceSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const actorUser = await prisma.user.findUnique({
        where: { id: req.user!.id },
        select: { id: true, fullName: true },
      });
      const updated = await clearanceService.correctClearanceRecord(
        req.params.clearanceId,
        req.body,
        { id: req.user!.id, fullName: actorUser?.fullName || "Admin" }
      );
      res.status(200).json({
        success: true,
        message: "Clearance record updated and year-wise Excel archive reconciled.",
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Explicit audited reactivation of an archived student (Admin only)
clearanceRouter.post(
  "/records/:clearanceId/reactivate",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN),
  validateBody(reactivateStudentSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await clearanceService.reactivateArchivedStudent(
        req.params.clearanceId,
        req.body,
        { id: req.user!.id }
      );
      res.status(200).json({
        success: true,
        message: "Archived student reactivated.",
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

// List all year-wise Excel archives and export statuses
clearanceRouter.get(
  "/archives",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN, RoleName.LIBRARIAN),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await archiveService.listYearlyArchives();
      res.status(200).json({
        success: true,
        message: "Yearly clearance archives retrieved",
        data,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Regenerate / safely retry a year-wise Excel archive (Admin & authorized Librarian)
clearanceRouter.post(
  "/archives/:passingOutYear/regenerate",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN, RoleName.LIBRARIAN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const year = Number(req.params.passingOutYear);
      if (!Number.isInteger(year) || year < 2000 || year > 2100) {
        throw ApiError.badRequest("Invalid passing-out year.");
      }
      const archive = await archiveService.generateYearlyClearanceArchive(
        year,
        req.user!.id
      );
      res.status(200).json({
        success: true,
        message: `Archive ${archive.fileName} regenerated successfully.`,
        data: archive,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Download a year-wise Excel archive (Admin only)
clearanceRouter.get(
  "/archives/:passingOutYear/download",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const year = Number(req.params.passingOutYear);
      if (!Number.isInteger(year) || year < 2000 || year > 2100) {
        throw ApiError.badRequest("Invalid passing-out year.");
      }
      const file = await archiveService.getYearlyArchiveDownload(year, req.user!.id);
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      res.setHeader("Content-Disposition", `attachment; filename="${file.fileName}"`);
      if (file.sha256Checksum) {
        res.setHeader("X-Archive-Checksum", file.sha256Checksum);
      }
      res.status(200).send(file.buffer);
    } catch (err) {
      next(err);
    }
  }
);
