import { Router, Request, Response, NextFunction } from "express";
import { RoleName } from "@prisma/client";
import { z } from "zod";
import { authenticate, authorizeRoles } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import * as scannerService from "../services/scanner.service";

export const scannerRouter = Router();
scannerRouter.use(authenticate, authorizeRoles(RoleName.LIBRARIAN, RoleName.SUPER_ADMIN));

const identifySchema = z.object({
  code: z.string().min(1, "Scanned code is required"),
});

// Identify physical copy from USB scanner, camera QR/barcode, or manual Copy ID
scannerRouter.post(
  "/identify",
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

// Generate printable Code128 Barcode + QR Code labels for all copies of a book
scannerRouter.get(
  "/labels/:catalogId",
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
