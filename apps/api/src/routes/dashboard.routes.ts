import { Router, Request, Response, NextFunction } from "express";
import { AccountStatus, BorrowStatus, CopyStatus, FineStatus, ReservationStatus, RoleName } from "@prisma/client";
import { prisma } from "../config/prisma";
import { authenticate, authorizeRoles } from "../middleware/auth";

export const dashboardRouter = Router();
dashboardRouter.use(authenticate);

// Student / Faculty Dashboard Summary
dashboardRouter.get(
  "/student",
  authorizeRoles(RoleName.STUDENT, RoleName.FACULTY),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.id;
      const now = new Date();
      const threeDaysFromNow = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);

      const [
        borrowedCount,
        dueSoonCount,
        overdueCount,
        unpaidFines,
        activeReservationsCount,
        recentBorrows,
        announcements,
      ] = await Promise.all([
        prisma.borrowTransaction.count({
          where: { borrowerId: userId, status: { in: [BorrowStatus.ACTIVE, BorrowStatus.OVERDUE] } },
        }),
        prisma.borrowTransaction.count({
          where: {
            borrowerId: userId,
            status: BorrowStatus.ACTIVE,
            dueDate: { gte: now, lte: threeDaysFromNow },
          },
        }),
        prisma.borrowTransaction.count({
          where: {
            borrowerId: userId,
            OR: [
              { status: BorrowStatus.OVERDUE },
              { status: BorrowStatus.ACTIVE, dueDate: { lt: now } },
            ],
          },
        }),
        prisma.fineRecord.findMany({
          where: {
            userId,
            status: { in: [FineStatus.UNPAID, FineStatus.PARTIALLY_PAID] },
          },
          select: { amount: true, paidAmount: true },
        }),
        prisma.reservation.count({
          where: {
            userId,
            status: { in: [ReservationStatus.PENDING, ReservationStatus.APPROVED, ReservationStatus.READY_FOR_PICKUP] },
          },
        }),
        prisma.borrowTransaction.findMany({
          where: { borrowerId: userId },
          take: 5,
          orderBy: { issueDate: "desc" },
          include: {
            copy: {
              select: {
                copyCode: true,
                catalog: { select: { title: true, catalogCode: true } },
              },
            },
          },
        }),
        prisma.announcement.findMany({
          take: 5,
          orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
          select: { id: true, title: true, content: true, isPinned: true, publishedAt: true },
        }),
      ]);

      const outstandingFinesInr = unpaidFines.reduce(
        (sum, f) => sum + (Number(f.amount) - Number(f.paidAmount)),
        0
      );

      res.status(200).json({
        success: true,
        message: "Student dashboard data retrieved",
        data: {
          borrowedCount,
          dueSoonCount,
          overdueCount,
          outstandingFinesInr,
          activeReservationsCount,
          recentBorrows,
          announcements,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// Librarian Dashboard Summary
dashboardRouter.get(
  "/librarian",
  authorizeRoles(RoleName.LIBRARIAN, RoleName.ADMIN, RoleName.SUPER_ADMIN),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const now = new Date();
      const [
        totalCatalogTitles,
        totalPhysicalCopies,
        availableCopies,
        issuedCopies,
        pendingApprovalsCount,
        overdueTransactionsCount,
        pendingReservationsCount,
        recentTransactions,
        announcements,
      ] = await Promise.all([
        prisma.bookCatalog.count({ where: { deletedAt: null } }),
        prisma.bookCopy.count({ where: { retiredAt: null } }),
        prisma.bookCopy.count({ where: { status: CopyStatus.AVAILABLE, retiredAt: null } }),
        prisma.bookCopy.count({ where: { status: CopyStatus.ISSUED, retiredAt: null } }),
        prisma.user.count({ where: { status: AccountStatus.PENDING_APPROVAL, deletedAt: null } }),
        prisma.borrowTransaction.count({
          where: {
            OR: [
              { status: BorrowStatus.OVERDUE },
              { status: BorrowStatus.ACTIVE, dueDate: { lt: now } },
            ],
          },
        }),
        prisma.reservation.count({ where: { status: ReservationStatus.PENDING } }),
        prisma.borrowTransaction.findMany({
          take: 8,
          orderBy: { issueDate: "desc" },
          include: {
            borrower: { select: { fullName: true, email: true } },
            copy: {
              select: {
                copyCode: true,
                catalog: { select: { title: true } },
              },
            },
          },
        }),
        prisma.announcement.findMany({
          take: 5,
          orderBy: [{ isPinned: "desc" }, { publishedAt: "desc" }],
          select: { id: true, title: true, content: true, isPinned: true, publishedAt: true },
        }),
      ]);

      res.status(200).json({
        success: true,
        message: "Librarian dashboard data retrieved",
        data: {
          totalCatalogTitles,
          totalPhysicalCopies,
          availableCopies,
          issuedCopies,
          pendingApprovalsCount,
          overdueTransactionsCount,
          pendingReservationsCount,
          recentTransactions,
          announcements,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

// Super Admin Dashboard Summary
dashboardRouter.get(
  "/admin",
  authorizeRoles(RoleName.SUPER_ADMIN, RoleName.ADMIN),
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const [
        totalUsers,
        activeStudents,
        activeLibrarians,
        pendingApprovals,
        totalCatalogTitles,
        totalPhysicalCopies,
        paymentsAgg,
        recentAuditLogs,
      ] = await Promise.all([
        prisma.user.count({ where: { deletedAt: null } }),
        prisma.user.count({
          where: { status: AccountStatus.ACTIVE, role: { name: RoleName.STUDENT }, deletedAt: null },
        }),
        prisma.user.count({
          where: { status: AccountStatus.ACTIVE, role: { name: RoleName.LIBRARIAN }, deletedAt: null },
        }),
        prisma.user.count({ where: { status: AccountStatus.PENDING_APPROVAL, deletedAt: null } }),
        prisma.bookCatalog.count({ where: { deletedAt: null } }),
        prisma.bookCopy.count({ where: { retiredAt: null } }),
        prisma.finePayment.aggregate({ _sum: { amount: true } }),
        prisma.auditLog.findMany({
          take: 10,
          orderBy: { createdAt: "desc" },
          include: { actor: { select: { fullName: true, email: true } } },
        }),
      ]);

      res.status(200).json({
        success: true,
        message: "Admin dashboard data retrieved",
        data: {
          totalUsers,
          activeStudents,
          activeLibrarians,
          pendingApprovals,
          totalCatalogTitles,
          totalPhysicalCopies,
          totalFinesCollectedInr: Number(paymentsAgg._sum.amount ?? 0),
          recentAuditLogs,
        },
      });
    } catch (err) {
      next(err);
    }
  }
);
