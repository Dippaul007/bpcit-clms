import { Router, Request, Response, NextFunction } from "express";
import { BorrowStatus, RoleName } from "@prisma/client";
import { issueBookSchema, returnBookSchema } from "@bpcit-clms/shared";
import { authenticate, authorizeRoles } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import * as circulationService from "../services/circulation.service";

export const circulationRouter = Router();
circulationRouter.use(authenticate);

// Issue a book copy (Librarian / Super Admin)
circulationRouter.post(
  "/issue",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  validateBody(issueBookSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const tx = await circulationService.issueBook(req.body, req.user!.id);
      res.status(201).json({
        success: true,
        message: "Book issued successfully",
        data: tx,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Return a book copy (Librarian / Super Admin)
circulationRouter.post(
  "/return",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  validateBody(returnBookSchema),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const result = await circulationService.returnBook(req.body, req.user!.id);
      res.status(200).json({
        success: true,
        message: "Book returned successfully",
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
);

// Renew a borrowed book (Student for own, or Librarian/Admin)
circulationRouter.post(
  "/:id/renew",
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const updated = await circulationService.renewBook(
        req.params.id,
        req.user!.id,
        req.user!.role
      );
      res.status(200).json({
        success: true,
        message: "Book renewed successfully",
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  }
);

// List borrowing transactions (Students see only their own; Librarians/Admins see all)
circulationRouter.get("/", async (req: Request, res: Response, next: NextFunction) => {
  try {
    const isStaff =
      req.user!.role === RoleName.LIBRARIAN || req.user!.role === RoleName.SUPER_ADMIN || req.user!.role === RoleName.ADMIN;

    const result = await circulationService.listBorrowTransactions({
      userId: isStaff ? (req.query.userId as string | undefined) : req.user!.id,
      status: req.query.status as BorrowStatus | undefined,
      page: req.query.page ? Number(req.query.page) : 1,
      limit: req.query.limit ? Number(req.query.limit) : 20,
    });

    res.status(200).json({
      success: true,
      message: "Transactions retrieved",
      data: result.items,
      meta: result.meta,
    });
  } catch (err) {
    next(err);
  }
});
