import { Router, Request, Response, NextFunction } from "express";
import { ReservationStatus, RoleName } from "@prisma/client";
import { createReservationSchema } from "@bpcit-clms/shared";
import { authenticate, authorizeRoles } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import * as reservationService from "../services/reservation.service";

export const reservationRouter = Router();
reservationRouter.use(authenticate);

// List reservations (students see own; staff see all)
reservationRouter.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isStaff =
      req.user!.role === RoleName.LIBRARIAN || req.user!.role === RoleName.SUPER_ADMIN || req.user!.role === RoleName.ADMIN;
    const list = await reservationService.listReservations({
      userId: isStaff ? undefined : req.user!.id,
      status: req.query.status as ReservationStatus | undefined,
    });
    res.status(200).json({
      success: true,
      message: "Reservations retrieved",
      data: list,
    });
  } catch (err) {
    next(err);
  }
});

// Create a book reservation
reservationRouter.post(
  "/",
  validateBody(createReservationSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const reservation = await reservationService.createReservation(
        req.user!.id,
        req.body.catalogId,
        req.body.notes
      );
      res.status(201).json({
        success: true,
        message: "Reservation submitted",
        data: reservation,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Approve reservation (Librarian / Super Admin)
reservationRouter.patch(
  "/:id/approve",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await reservationService.approveReservation(req.params.id, req.user!.id);
      res.status(200).json({
        success: true,
        message: "Reservation approved",
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Reject reservation (Librarian / Super Admin)
reservationRouter.patch(
  "/:id/reject",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await reservationService.rejectOrCancelReservation(
        req.params.id,
        req.user!.id,
        "REJECTED"
      );
      res.status(200).json({ success: true, message: "Reservation rejected", data: updated });
    } catch (err) {
      next(err);
    }
  }
);

// Cancel own reservation (Student / Faculty)
reservationRouter.patch(
  "/:id/cancel",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await reservationService.rejectOrCancelReservation(
        req.params.id,
        req.user!.id,
        "CANCELLED"
      );
      res.status(200).json({ success: true, message: "Reservation cancelled", data: updated });
    } catch (err) {
      next(err);
    }
  }
);
