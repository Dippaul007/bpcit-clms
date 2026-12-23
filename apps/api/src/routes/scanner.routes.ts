import { Router, Request, Response, NextFunction } from "express";
import { RoleName } from "@prisma/client";
import { z } from "zod";
import { authenticate, authorizeRoles } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { ApiError } from "../utils/apiError";
import * as scannerService from "../services/scanner.service";

export const scannerRouter = Router();
scannerRouter.use(authenticate);

const identifySchema = z.object({
  code: z.string().min(1, "Scanned code is required"),
});

// Identify physical book copy from USB scanner, camera QR/barcode, or manual Copy ID
scannerRouter.post(
  "/identify",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  validateBody(identifySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await scannerService.identifyCopyByScan(req.body.code);
      res.status(200).json({
        success: true,
        message: "Book copy identified",
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Identify student from ID card Code 128 barcode or permanent enrollment number
scannerRouter.post(
  "/identify-student",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  validateBody(identifySchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await scannerService.identifyStudentByScan(req.body.code);
      res.status(200).json({
        success: true,
        message: "Student identified",
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Printable Student Library ID Card (staff or the owning student only)
scannerRouter.get(
  "/student-card/:studentId",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const isStaff =
        req.user!.role === RoleName.LIBRARIAN ||
        req.user!.role === RoleName.SUPER_ADMIN || req.user!.role === RoleName.ADMIN;
      const targetId =
        req.params.studentId === "me" ? req.user!.id : req.params.studentId;

      if (!isStaff && targetId !== req.user!.id) {
        throw ApiError.forbidden("You can only view your own library ID card.");
      }

      const card = await scannerService.getStudentIdCard(targetId);
      if (!isStaff && card.userId !== req.user!.id) {
        throw ApiError.forbidden("You can only view your own library ID card.");
      }

      res.status(200).json({
        success: true,
        message: "Student library ID card retrieved",
        data: card,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Generate printable Code128 Barcode + QR Code labels for all copies of a book
scannerRouter.get(
  "/labels/:catalogId",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await scannerService.getPrintableLabelsForCatalog(req.params.catalogId);
      res.status(200).json({
        success: true,
        message: "Printable labels generated",
        data,
      });
    } catch (err) {
      next(err);
    }
  }
);
