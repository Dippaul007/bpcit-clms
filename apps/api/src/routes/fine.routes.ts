import { Router, Request, Response, NextFunction } from "express";
import { FineStatus, RoleName } from "@prisma/client";
import { recordFinePaymentSchema } from "@bpcit-clms/shared";
import { authenticate, authorizeRoles } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import * as fineService from "../services/fine.service";

export const fineRouter = Router();
fineRouter.use(authenticate);

// List fines (students see only their own; staff see all)
fineRouter.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isStaff =
      req.user!.role === RoleName.LIBRARIAN || req.user!.role === RoleName.SUPER_ADMIN || req.user!.role === RoleName.ADMIN;
    const fines = await fineService.listFines({
      userId: isStaff ? (req.query.userId as string | undefined) : req.user!.id,
      status: req.query.status as FineStatus | undefined,
    });
    res.status(200).json({
      success: true,
      message: "Fines retrieved",
      data: fines,
    });
  } catch (err) {
    next(err);
  }
});

// Record fine payment (Librarian / Super Admin)
fineRouter.post(
  "/:id/payments",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  validateBody(recordFinePaymentSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await fineService.recordFinePayment(
        req.params.id,
        req.body,
        req.user!.id
      );
      res.status(201).json({
        success: true,
        message: `Payment recorded. Receipt: ${result.payment.receiptNumber}`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Waive fine (Super Admin)
fineRouter.patch(
  "/:id/waive",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await fineService.waiveFine(req.params.id, req.user!.id);
      res.status(200).json({
        success: true,
        message: "Fine waived",
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  }
);
