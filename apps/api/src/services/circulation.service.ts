import {
  AccountStatus,
  BookCondition,
  BorrowStatus,
  CopyStatus,
  FineStatus,
  FineType,
  NotificationType,
  ReservationStatus,
  RoleName,
} from "@prisma/client";
import type { IssueBookInput, ReturnBookInput } from "@bpcit-clms/shared";
import { prisma } from "../config/prisma";
import { ApiError } from "../utils/apiError";
import { parseScannedCode } from "./scanner.service";
import { calculateOverdueFine, getLibraryPolicies } from "./settings.service";
import { sendInAppNotification } from "./notification.service";
import { recordAuditLog } from "./audit.service";

function generateReceiptCode(prefix: string): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `${prefix}-${year}-${rand}`;
}

async function resolveDueDateSkippingHolidays(days: number): Promise<Date> {
  const due = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  const holidays = await prisma.holiday.findMany({
    where: { date: { gte: new Date() } },
    select: { date: true },
  });
  const holidaySet = new Set(holidays.map((h) => h.date.toISOString().slice(0, 10)));

  // Push forward if due date lands on a Sunday or configured library holiday
  let safety = 0;
  while (safety < 14) {
    const iso = due.toISOString().slice(0, 10);
    if (due.getDay() !== 0 && !holidaySet.has(iso)) {
      break;
    }
    due.setDate(due.getDate() + 1);
    safety++;
  }
  return due;
}

export async function issueBook(input: IssueBookInput, issuerId: string) {
  const copyCode = parseScannedCode(input.copyCode);
  const identifier = input.borrowerIdentifier.trim();
  const policies = await getLibraryPolicies();

  // 1. Resolve borrower by studentCode, enrollmentNumber, facultyCode, or email
  const borrower = await prisma.user.findFirst({
    where: {
      deletedAt: null,
      OR: [
        { email: identifier.toLowerCase() },
        { studentProfile: { studentCode: identifier.toUpperCase() } },
        { studentProfile: { enrollmentNumber: identifier } },
        { facultyProfile: { facultyCode: identifier.toUpperCase() } },
      ],
    },
    include: {
      role: true,
      studentProfile: true,
      facultyProfile: true,
    },
  });

  if (!borrower) {
    throw ApiError.notFound(`No member found matching "${identifier}"`);
  }
  if (borrower.studentProfile?.isArchived) {
    throw ApiError.forbidden(
      "This student has completed final library clearance and is archived (passed out). New borrowing is disabled."
    );
  }
  if (borrower.status !== AccountStatus.ACTIVE) {
    throw ApiError.forbidden(`Borrower account is ${borrower.status}`);
  }

  const maxLimit =
    borrower.role.name === RoleName.FACULTY
      ? borrower.facultyProfile?.maxBorrowLimit ?? policies.facultyMaxBorrowLimit
      : borrower.studentProfile?.maxBorrowLimit ?? policies.studentMaxBorrowLimit;

  const activeBorrowsCount = await prisma.borrowTransaction.count({
    where: {
      borrowerId: borrower.id,
      status: { in: [BorrowStatus.ACTIVE, BorrowStatus.OVERDUE] },
    },
  });

  if (activeBorrowsCount >= maxLimit) {
    throw ApiError.badRequest(
      `Borrowing limit reached (${activeBorrowsCount}/${maxLimit} books currently issued).`
    );
  }

  const loanDays =
    borrower.role.name === RoleName.FACULTY
      ? policies.facultyBorrowDays
      : policies.studentBorrowDays;
  const dueDate = await resolveDueDateSkippingHolidays(loanDays);

  // 2. Atomic transaction with optimistic/conditional copy lock to prevent double-issue
  const result = await prisma.$transaction(async (tx) => {
    const copy = await tx.bookCopy.findFirst({
      where: { OR: [{ copyCode }, { barcodeValue: copyCode }] },
      include: { catalog: true },
    });

    if (!copy || copy.retiredAt) {
      throw ApiError.notFound(`Physical copy "${copyCode}" not found`);
    }

    // Check if copy is reserved by this user or available
    let matchingReservationId: string | null = null;
    if (copy.status === CopyStatus.RESERVED) {
      const resv = await tx.reservation.findFirst({
        where: {
          catalogId: copy.catalogId,
          userId: borrower.id,
          status: { in: [ReservationStatus.APPROVED, ReservationStatus.READY_FOR_PICKUP] },
        },
      });
      if (!resv) {
        throw ApiError.conflict("This copy is reserved for another member.");
      }
      matchingReservationId = resv.id;
    } else if (copy.status !== CopyStatus.AVAILABLE) {
      throw ApiError.conflict(`Cannot issue copy: current status is ${copy.status}`);
    }

    // Conditional update prevents race conditions if two librarians scan simultaneously
    const updated = await tx.bookCopy.updateMany({
      where: { id: copy.id, status: copy.status },
      data: { status: CopyStatus.ISSUED },
    });

    if (updated.count !== 1) {
      throw ApiError.conflict("This copy was just issued by another terminal.");
    }

    const borrowTx = await tx.borrowTransaction.create({
      data: {
        receiptCode: generateReceiptCode("ISS"),
        copyId: copy.id,
        borrowerId: borrower.id,
        issuedById: issuerId,
        dueDate,
        status: BorrowStatus.ACTIVE,
        notes: input.notes,
      },
      include: {
        copy: { include: { catalog: { select: { title: true, catalogCode: true } } } },
        borrower: { select: { id: true, fullName: true, email: true } },
      },
    });

    if (matchingReservationId) {
      await tx.reservation.update({
        where: { id: matchingReservationId },
        data: { status: ReservationStatus.FULFILLED, fulfilledAt: new Date() },
      });
    }

    return borrowTx;
  });

  await sendInAppNotification({
    userId: borrower.id,
    type: NotificationType.ISSUE_CONFIRMATION,
    title: "Book Issued",
    message: `"${result.copy.catalog.title}" (${result.copy.copyCode}) has been issued to you. Due date: ${dueDate.toLocaleDateString("en-IN")}. Receipt: ${result.receiptCode}`,
  });

  await recordAuditLog({
    actorId: issuerId,
    action: "BOOK_ISSUED",
    entityType: "BorrowTransaction",
    entityId: result.id,
    details: { copyCode: result.copy.copyCode, borrowerId: borrower.id, dueDate },
  });

  return result;
}

export async function returnBook(input: ReturnBookInput, receiverId: string) {
  const copyCode = parseScannedCode(input.copyCode);
  const policies = await getLibraryPolicies();
  const returnDate = new Date();

  const outcome = await prisma.$transaction(async (tx) => {
    const copy = await tx.bookCopy.findFirst({
      where: { OR: [{ copyCode }, { barcodeValue: copyCode }] },
      include: { catalog: true },
    });

    if (!copy) {
      throw ApiError.notFound(`Physical copy "${copyCode}" not found`);
    }

    const activeBorrow = await tx.borrowTransaction.findFirst({
      where: {
        copyId: copy.id,
        status: { in: [BorrowStatus.ACTIVE, BorrowStatus.OVERDUE] },
      },
      include: {
        borrower: { include: { role: true } },
      },
    });

    if (!activeBorrow) {
      throw ApiError.badRequest(`Copy "${copy.copyCode}" is not currently issued.`);
    }

    const dailyRate =
      activeBorrow.borrower.role.name === RoleName.FACULTY
        ? policies.facultyDailyFineInr
        : policies.studentDailyFineInr;

    const { overdueDays, fineAmount } = calculateOverdueFine({
      dueDate: activeBorrow.dueDate,
      returnDate,
      gracePeriodDays: policies.gracePeriodDays,
      dailyRateInr: dailyRate,
      maxFineInr: policies.maxFinePerBookInr,
    });

    const returnTx = await tx.returnTransaction.create({
      data: {
        receiptCode: generateReceiptCode("RET"),
        borrowTransactionId: activeBorrow.id,
        receivedById: receiverId,
        returnDate,
        overdueDays,
        conditionOnReturn: input.conditionOnReturn as BookCondition,
        remarks: input.remarks,
      },
    });

    await tx.borrowTransaction.update({
      where: { id: activeBorrow.id },
      data: { status: BorrowStatus.RETURNED },
    });

    let fineRecord = null;
    if (fineAmount > 0) {
      fineRecord = await tx.fineRecord.create({
        data: {
          userId: activeBorrow.borrowerId,
          borrowTransactionId: activeBorrow.id,
          type: FineType.OVERDUE,
          amount: fineAmount,
          status: FineStatus.UNPAID,
          reason: `Overdue by ${overdueDays} day(s) for ${copy.catalog.title} (${copy.copyCode})`,
        },
      });
    }

    // Check if there is an approved/pending reservation queue for this book
    const nextReservation = await tx.reservation.findFirst({
      where: {
        catalogId: copy.catalogId,
        status: { in: [ReservationStatus.APPROVED, ReservationStatus.PENDING] },
      },
      orderBy: { queuePos: "asc" },
    });

    const isDamaged = input.conditionOnReturn === BookCondition.DAMAGED;
    const nextCopyStatus = isDamaged
      ? CopyStatus.DAMAGED
      : nextReservation
      ? CopyStatus.RESERVED
      : CopyStatus.AVAILABLE;

    await tx.bookCopy.update({
      where: { id: copy.id },
      data: {
        status: nextCopyStatus,
        condition: input.conditionOnReturn as BookCondition,
      },
    });

    if (isDamaged) {
      await tx.damagedBook.create({
        data: {
          copyId: copy.id,
          reportedById: receiverId,
          severity: BookCondition.DAMAGED,
          description: input.remarks || "Returned in damaged condition",
        },
      });
    }

    if (!isDamaged && nextReservation) {
      const expiresAt = new Date(
        Date.now() + policies.reservationExpiryHours * 60 * 60 * 1000
      );
      await tx.reservation.update({
        where: { id: nextReservation.id },
        data: { status: ReservationStatus.READY_FOR_PICKUP, expiresAt },
      });
    }

    return {
      returnTx,
      copy,
      borrowerId: activeBorrow.borrowerId,
      overdueDays,
      fineAmount,
      fineRecord,
      nextReservationUserId: !isDamaged && nextReservation ? nextReservation.userId : null,
    };
  });

  await sendInAppNotification({
    userId: outcome.borrowerId,
    type: NotificationType.RETURN_CONFIRMATION,
    title: "Book Returned",
    message: `"${outcome.copy.catalog.title}" (${outcome.copy.copyCode}) has been returned. Receipt: ${outcome.returnTx.receiptCode}${
      outcome.fineAmount > 0 ? `. Overdue fine generated: ₹${outcome.fineAmount}` : ""
    }.`,
  });

  if (outcome.nextReservationUserId) {
    await sendInAppNotification({
      userId: outcome.nextReservationUserId,
      type: NotificationType.RESERVATION_READY,
      title: "Reserved Book Ready for Pickup",
      message: `"${outcome.copy.catalog.title}" is now available at BPCIT Central Library. Please collect it before your reservation expires.`,
    });
  }

  await recordAuditLog({
    actorId: receiverId,
    action: "BOOK_RETURNED",
    entityType: "ReturnTransaction",
    entityId: outcome.returnTx.id,
    details: {
      copyCode: outcome.copy.copyCode,
      overdueDays: outcome.overdueDays,
      fineAmount: outcome.fineAmount,
    },
  });

  return outcome;
}

export async function renewBook(borrowTransactionId: string, actorId: string, actorRole: RoleName) {
  const policies = await getLibraryPolicies();

  const borrow = await prisma.borrowTransaction.findUnique({
    where: { id: borrowTransactionId },
    include: {
      copy: { include: { catalog: true } },
      borrower: { include: { role: true } },
    },
  });

  if (!borrow) throw ApiError.notFound("Borrow transaction not found");

  if (actorRole === RoleName.STUDENT && borrow.borrowerId !== actorId) {
    throw ApiError.forbidden("You can only renew your own borrowed books");
  }

  if (borrow.status !== BorrowStatus.ACTIVE) {
    throw ApiError.badRequest("Only active, non-overdue loans can be renewed");
  }

  if (borrow.dueDate < new Date()) {
    throw ApiError.badRequest("Overdue books cannot be renewed. Please return the book first.");
  }

  if (borrow.renewalCount >= policies.maxRenewals) {
    throw ApiError.badRequest(`Maximum renewal limit (${policies.maxRenewals}) reached.`);
  }

  const pendingReservations = await prisma.reservation.count({
    where: {
      catalogId: borrow.copy.catalogId,
      status: { in: [ReservationStatus.PENDING, ReservationStatus.APPROVED] },
    },
  });

  if (pendingReservations > 0) {
    throw ApiError.conflict("Cannot renew: another member has reserved this title.");
  }

  const extraDays =
    borrow.borrower.role.name === RoleName.FACULTY
      ? policies.facultyBorrowDays
      : policies.studentBorrowDays;

  const newDueDate = new Date(borrow.dueDate.getTime() + extraDays * 24 * 60 * 60 * 1000);

  const updated = await prisma.borrowTransaction.update({
    where: { id: borrow.id },
    data: {
      dueDate: newDueDate,
      renewalCount: { increment: 1 },
    },
  });

  await recordAuditLog({
    actorId,
    action: "BOOK_RENEWED",
    entityType: "BorrowTransaction",
    entityId: borrow.id,
    details: { newDueDate, renewalCount: updated.renewalCount },
  });

  return updated;
}

export async function listBorrowTransactions(params: {
  userId?: string;
  status?: BorrowStatus;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(50, Math.max(1, params.limit ?? 20));
  const where = {
    ...(params.userId ? { borrowerId: params.userId } : {}),
    ...(params.status ? { status: params.status } : {}),
  };

  const [total, items] = await Promise.all([
    prisma.borrowTransaction.count({ where }),
    prisma.borrowTransaction.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { issueDate: "desc" },
      include: {
        borrower: {
          select: {
            id: true,
            fullName: true,
            email: true,
            studentProfile: { select: { studentCode: true, enrollmentNumber: true } },
          },
        },
        copy: {
          select: {
            id: true,
            copyCode: true,
            catalog: { select: { id: true, title: true, catalogCode: true } },
          },
        },
        returnTransaction: true,
      },
    }),
  ]);

  return {
    items,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 },
  };
}
