import {
  AccountStatus,
  ArchiveExportStatus,
  BorrowStatus,
  ClearanceStatus,
  FineStatus,
  Prisma,
} from "@prisma/client";
import type {
  CompleteClearanceInput,
  ReactivateStudentInput,
  UpdateClearanceInput,
} from "@bpcit-clms/shared";
import { prisma } from "../config/prisma";
import { ApiError } from "../utils/apiError";
import { recordAuditLog } from "./audit.service";
import { generateYearlyClearanceArchive } from "./clearanceArchive.service";

export interface ClearanceSearchFilter {
  q?: string;
  departmentId?: string;
  admissionYear?: number;
  classRollNumber?: string;
  passingOutYear?: number;
  includeArchived?: boolean;
  page?: number;
  limit?: number;
}

/**
 * Evaluates a student's real-time final library clearance eligibility.
 */
export async function checkStudentClearanceEligibility(studentIdOrUserId: string) {
  const profile = await prisma.studentProfile.findFirst({
    where: {
      OR: [{ id: studentIdOrUserId }, { userId: studentIdOrUserId }],
    },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          phone: true,
          status: true,
        },
      },
      department: { select: { id: true, code: true, name: true } },
      course: { select: { id: true, code: true, name: true } },
      semester: { select: { id: true, number: true, name: true } },
      clearanceRecord: true,
    },
  });

  if (!profile) {
    throw ApiError.notFound("Student record not found.");
  }

  const now = new Date();
  const [totalBooksBorrowed, activeBorrows, unpaidFines] = await Promise.all([
    prisma.borrowTransaction.count({
      where: { borrowerId: profile.userId },
    }),
    prisma.borrowTransaction.findMany({
      where: {
        borrowerId: profile.userId,
        status: { in: [BorrowStatus.ACTIVE, BorrowStatus.OVERDUE] },
      },
      include: {
        copy: {
          select: {
            copyCode: true,
            catalog: { select: { title: true, catalogCode: true } },
          },
        },
      },
      orderBy: { dueDate: "asc" },
    }),
    prisma.fineRecord.findMany({
      where: {
        userId: profile.userId,
        status: { in: [FineStatus.UNPAID, FineStatus.PARTIALLY_PAID] },
      },
      select: { id: true, amount: true, paidAmount: true, reason: true, status: true },
    }),
  ]);

  const overdueBorrows = activeBorrows.filter(
    (b) => b.status === BorrowStatus.OVERDUE || b.dueDate < now
  );
  const outstandingFinesInr = unpaidFines.reduce(
    (sum, f) => sum + (Number(f.amount) - Number(f.paidAmount)),
    0
  );

  const blockingReasons: string[] = [];
  if (activeBorrows.length > 0) {
    blockingReasons.push(`${activeBorrows.length} issued book(s) have not been returned.`);
  }
  if (overdueBorrows.length > 0) {
    blockingReasons.push(`${overdueBorrows.length} book(s) are currently overdue.`);
  }
  if (outstandingFinesInr > 0) {
    blockingReasons.push(`Outstanding library dues of ₹${outstandingFinesInr.toFixed(2)} remain unpaid.`);
  }
  if (profile.isArchived && profile.clearanceRecord) {
    blockingReasons.push("Student has already completed final clearance and is archived.");
  }

  return {
    student: {
      id: profile.id,
      userId: profile.userId,
      fullName: profile.user.fullName,
      email: profile.user.email,
      accountStatus: profile.user.status,
      enrollmentNumber: profile.enrollmentNumber,
      studentCode: profile.studentCode,
      classRollNumber: profile.classRollNumber,
      admissionYear: profile.admissionYear,
      admissionSemester: profile.admissionSemester,
      academicYear: profile.academicYear,
      department: profile.department,
      course: profile.course,
      currentSemester: profile.semester,
      isArchived: profile.isArchived,
      archivedAt: profile.archivedAt,
      passingOutYear: profile.passingOutYear,
    },
    obligations: {
      totalBooksBorrowed,
      activeBooksCount: activeBorrows.length,
      overdueBooksCount: overdueBorrows.length,
      outstandingFinesInr,
      activeBorrows: activeBorrows.map((b) => ({
        id: b.id,
        receiptCode: b.receiptCode,
        copyCode: b.copy.copyCode,
        title: b.copy.catalog.title,
        dueDate: b.dueDate,
        status: b.status,
      })),
      unpaidFines,
    },
    eligibleForClearance: blockingReasons.length === 0,
    blockingReasons,
    existingClearance: profile.clearanceRecord,
  };
}

/**
 * Searches active students (or archived students when includeArchived is true)
 * for graduation & clearance review.
 */
export async function searchStudentsForClearance(filter: ClearanceSearchFilter) {
  const page = Math.max(1, filter.page ?? 1);
  const limit = Math.min(50, Math.max(1, filter.limit ?? 15));
  const skip = (page - 1) * limit;

  const where: Prisma.StudentProfileWhereInput = {
    isArchived: Boolean(filter.includeArchived),
    ...(filter.departmentId ? { departmentId: filter.departmentId } : {}),
    ...(filter.admissionYear ? { admissionYear: filter.admissionYear } : {}),
    ...(filter.passingOutYear ? { passingOutYear: filter.passingOutYear } : {}),
    ...(filter.classRollNumber
      ? { classRollNumber: { contains: filter.classRollNumber.trim(), mode: "insensitive" } }
      : {}),
  };

  if (filter.q && filter.q.trim()) {
    const q = filter.q.trim();
    where.OR = [
      { enrollmentNumber: { contains: q, mode: "insensitive" } },
      { studentCode: { contains: q, mode: "insensitive" } },
      { classRollNumber: { contains: q, mode: "insensitive" } },
      { user: { fullName: { contains: q, mode: "insensitive" } } },
      { user: { email: { contains: q, mode: "insensitive" } } },
    ];
  }

  const [total, items] = await Promise.all([
    prisma.studentProfile.count({ where }),
    prisma.studentProfile.findMany({
      where,
      skip,
      take: limit,
      orderBy: [{ updatedAt: "desc" }],
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            status: true,
            borrowTransactions: {
              where: { status: { in: [BorrowStatus.ACTIVE, BorrowStatus.OVERDUE] } },
              select: { id: true },
            },
            fineRecords: {
              where: { status: { in: [FineStatus.UNPAID, FineStatus.PARTIALLY_PAID] } },
              select: { amount: true, paidAmount: true },
            },
          },
        },
        department: { select: { id: true, code: true, name: true } },
        semester: { select: { number: true, name: true } },
        clearanceRecord: true,
      },
    }),
  ]);

  return {
    items: items.map((p) => {
      const pendingBooks = p.user.borrowTransactions.length;
      const pendingFinesInr = p.user.fineRecords.reduce(
        (sum, f) => sum + (Number(f.amount) - Number(f.paidAmount)),
        0
      );
      return {
        id: p.id,
        userId: p.userId,
        fullName: p.user.fullName,
        email: p.user.email,
        accountStatus: p.user.status,
        enrollmentNumber: p.enrollmentNumber,
        classRollNumber: p.classRollNumber,
        admissionYear: p.admissionYear,
        admissionSemester: p.admissionSemester,
        academicYear: p.academicYear,
        department: p.department,
        currentSemester: p.semester,
        isArchived: p.isArchived,
        archivedAt: p.archivedAt,
        passingOutYear: p.passingOutYear,
        pendingBooks,
        pendingFinesInr,
        eligibleForClearance: !p.isArchived && pendingBooks === 0 && pendingFinesInr <= 0,
        clearanceRecord: p.clearanceRecord,
      };
    }),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

/**
 * Completes final library clearance atomically, archives the student (preserving all history),
 * and generates/updates the year-wise Excel archive for the student's passing-out year.
 */
export async function completeStudentClearance(
  input: CompleteClearanceInput,
  actor: { id: string; fullName: string; role: string }
) {
  const eligibility = await checkStudentClearanceEligibility(input.studentId);
  const { student, obligations } = eligibility;

  if (student.isArchived && eligibility.existingClearance) {
    throw ApiError.conflict("This student has already been cleared and archived.");
  }

  const hasBlockers =
    obligations.activeBooksCount > 0 ||
    obligations.overdueBooksCount > 0 ||
    obligations.outstandingFinesInr > 0;

  if (hasBlockers) {
    if (!input.allowException) {
      throw ApiError.badRequest(
        `Cannot complete clearance: ${eligibility.blockingReasons.join(" ")}`
      );
    }
    if (!input.exceptionReason || input.exceptionReason.trim().length < 5) {
      throw ApiError.badRequest("An exception reason is required when approving exception clearance.");
    }
  }

  const parsedClearanceDate = new Date(input.clearanceDate);
  if (Number.isNaN(parsedClearanceDate.getTime())) {
    throw ApiError.badRequest("Invalid actual clearance date.");
  }

  const clearanceStatus = hasBlockers
    ? ClearanceStatus.CLEARED_WITH_EXCEPTION
    : ClearanceStatus.CLEARED;

  const clearanceRecord = await prisma.$transaction(async (tx) => {
    const rec = await tx.studentClearanceRecord.create({
      data: {
        studentProfileId: student.id,
        enrollmentNumber: student.enrollmentNumber,
        studentName: student.fullName,
        collegeRollNumber: student.classRollNumber,
        departmentCode: student.department.code,
        departmentName: student.department.name,
        admissionYear: student.admissionYear,
        admissionSemester: student.admissionSemester,
        finalSemester: input.finalSemester ?? student.currentSemester.number,
        batch:
          input.batch ||
          (student.admissionYear ? `${student.admissionYear}-${input.passingOutYear}` : null),
        passingOutYear: input.passingOutYear,
        clearanceDate: parsedClearanceDate,
        status: clearanceStatus,
        totalBooksBorrowed: obligations.totalBooksBorrowed,
        allBooksReturned: obligations.activeBooksCount === 0,
        outstandingDuesStatus:
          obligations.outstandingFinesInr > 0
            ? `DUE: INR ${obligations.outstandingFinesInr.toFixed(2)}`
            : "NIL",
        outstandingFinesInr: obligations.outstandingFinesInr,
        exceptionApproved: hasBlockers,
        exceptionReason: hasBlockers ? input.exceptionReason!.trim() : null,
        approvedById: actor.id,
        approvedByName: actor.fullName,
        remarks: input.remarks || null,
      },
    });

    await tx.studentProfile.update({
      where: { id: student.id },
      data: {
        isArchived: true,
        archivedAt: new Date(),
        passingOutYear: input.passingOutYear,
      },
    });

    if (input.disableStudentLogin !== false) {
      await tx.user.update({
        where: { id: student.userId },
        data: { status: AccountStatus.DEACTIVATED },
      });
    }

    return rec;
  });

  await recordAuditLog({
    actorId: actor.id,
    action: hasBlockers ? "STUDENT_CLEARED_WITH_EXCEPTION" : "STUDENT_FINAL_CLEARANCE_COMPLETED",
    entityType: "StudentClearanceRecord",
    entityId: clearanceRecord.id,
    details: {
      enrollmentNumber: student.enrollmentNumber,
      passingOutYear: input.passingOutYear,
      clearanceDate: parsedClearanceDate.toISOString(),
      exceptionApproved: hasBlockers,
      exceptionReason: hasBlockers ? input.exceptionReason : undefined,
      remarks: input.remarks,
    },
  });

  // Generate/update the year-wise Excel archive for the student's passing-out year
  let archiveExport: { status: string; fileName: string; error?: string } = {
    status: ArchiveExportStatus.PENDING,
    fileName: `Library_Clearance_${input.passingOutYear}.xlsx`,
  };
  try {
    const archive = await generateYearlyClearanceArchive(input.passingOutYear, actor.id);
    archiveExport = { status: archive.status, fileName: archive.fileName };
  } catch (err) {
    archiveExport = {
      status: ArchiveExportStatus.FAILED,
      fileName: `Library_Clearance_${input.passingOutYear}.xlsx`,
      error: err instanceof Error ? err.message : "Excel export failed",
    };
  }

  return {
    clearanceRecord,
    archiveExport,
  };
}

/**
 * Authorized correction of a clearance record (Admin only) with full audit trail
 * and safe regeneration of affected year-wise Excel archives.
 */
export async function correctClearanceRecord(
  clearanceId: string,
  input: UpdateClearanceInput,
  actor: { id: string; fullName: string }
) {
  const existing = await prisma.studentClearanceRecord.findUnique({
    where: { id: clearanceId },
  });
  if (!existing) {
    throw ApiError.notFound("Clearance record not found.");
  }

  const nextPassingYear = input.passingOutYear ?? existing.passingOutYear;
  const nextClearanceDate = input.clearanceDate
    ? new Date(input.clearanceDate)
    : existing.clearanceDate;

  if (Number.isNaN(nextClearanceDate.getTime())) {
    throw ApiError.badRequest("Invalid clearance date.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const rec = await tx.studentClearanceRecord.update({
      where: { id: clearanceId },
      data: {
        passingOutYear: nextPassingYear,
        clearanceDate: nextClearanceDate,
        batch: input.batch ?? existing.batch,
        finalSemester: input.finalSemester ?? existing.finalSemester,
        remarks: input.remarks ?? existing.remarks,
      },
    });

    if (nextPassingYear !== existing.passingOutYear) {
      await tx.studentProfile.update({
        where: { id: existing.studentProfileId },
        data: { passingOutYear: nextPassingYear },
      });
    }
    return rec;
  });

  await recordAuditLog({
    actorId: actor.id,
    action: "STUDENT_CLEARANCE_CORRECTED",
    entityType: "StudentClearanceRecord",
    entityId: clearanceId,
    details: {
      enrollmentNumber: existing.enrollmentNumber,
      previous: {
        passingOutYear: existing.passingOutYear,
        clearanceDate: existing.clearanceDate.toISOString(),
        remarks: existing.remarks,
      },
      updated: {
        passingOutYear: nextPassingYear,
        clearanceDate: nextClearanceDate.toISOString(),
        remarks: updated.remarks,
      },
      reason: input.correctionReason,
    },
  });

  // Reconcile both old and new yearly Excel archives if passing-out year changed
  await generateYearlyClearanceArchive(nextPassingYear, actor.id).catch(() => undefined);
  if (nextPassingYear !== existing.passingOutYear) {
    await generateYearlyClearanceArchive(existing.passingOutYear, actor.id).catch(() => undefined);
  }

  return updated;
}

/**
 * Explicit, audited reactivation of an archived student (Admin only).
 */
export async function reactivateArchivedStudent(
  clearanceId: string,
  input: ReactivateStudentInput,
  actor: { id: string }
) {
  const existing = await prisma.studentClearanceRecord.findUnique({
    where: { id: clearanceId },
    include: { studentProfile: true },
  });
  if (!existing) {
    throw ApiError.notFound("Clearance record not found.");
  }

  await prisma.$transaction([
    prisma.studentProfile.update({
      where: { id: existing.studentProfileId },
      data: { isArchived: false, archivedAt: null },
    }),
    prisma.user.update({
      where: { id: existing.studentProfile.userId },
      data: { status: AccountStatus.ACTIVE },
    }),
    prisma.studentClearanceRecord.update({
      where: { id: clearanceId },
      data: {
        status: ClearanceStatus.REACTIVATED,
        reactivatedAt: new Date(),
        reactivatedById: actor.id,
        reactivationReason: input.reason,
      },
    }),
  ]);

  await recordAuditLog({
    actorId: actor.id,
    action: "ARCHIVED_STUDENT_REACTIVATED",
    entityType: "StudentClearanceRecord",
    entityId: clearanceId,
    details: {
      enrollmentNumber: existing.enrollmentNumber,
      reason: input.reason,
    },
  });

  return { reactivated: true, enrollmentNumber: existing.enrollmentNumber };
}

/**
 * Clearance & Archive dashboard metrics for Admin and Librarian.
 */
export async function getClearanceDashboard() {
  const [
    totalActiveStudents,
    archivedStudents,
    clearedRecords,
    activeStudentsWithBooks,
    activeStudentsWithFines,
    archives,
  ] = await Promise.all([
    prisma.studentProfile.count({ where: { isArchived: false } }),
    prisma.studentProfile.count({ where: { isArchived: true } }),
    prisma.studentClearanceRecord.findMany({
      where: { status: { in: [ClearanceStatus.CLEARED, ClearanceStatus.CLEARED_WITH_EXCEPTION] } },
      select: { departmentCode: true, passingOutYear: true, clearanceDate: true },
    }),
    prisma.studentProfile.count({
      where: {
        isArchived: false,
        user: {
          borrowTransactions: {
            some: { status: { in: [BorrowStatus.ACTIVE, BorrowStatus.OVERDUE] } },
          },
        },
      },
    }),
    prisma.studentProfile.count({
      where: {
        isArchived: false,
        user: {
          fineRecords: {
            some: { status: { in: [FineStatus.UNPAID, FineStatus.PARTIALLY_PAID] } },
          },
        },
      },
    }),
    prisma.yearlyClearanceArchive.findMany({
      orderBy: { passingOutYear: "desc" },
      select: {
        passingOutYear: true,
        fileName: true,
        status: true,
        rowCount: true,
        fileSizeBytes: true,
        errorMessage: true,
        generatedAt: true,
      },
    }),
  ]);

  const byDepartment: Record<string, number> = {};
  const byPassingOutYear: Record<string, number> = {};
  for (const r of clearedRecords) {
    byDepartment[r.departmentCode] = (byDepartment[r.departmentCode] ?? 0) + 1;
    byPassingOutYear[String(r.passingOutYear)] =
      (byPassingOutYear[String(r.passingOutYear)] ?? 0) + 1;
  }

  const eligibleForClearance = Math.max(
    0,
    totalActiveStudents - Math.max(activeStudentsWithBooks, activeStudentsWithFines)
  );

  return {
    summary: {
      totalActiveStudents,
      eligibleForClearance,
      archivedStudents,
      clearedStudents: clearedRecords.length,
      studentsWithPendingBooks: activeStudentsWithBooks,
      studentsWithOutstandingDues: activeStudentsWithFines,
      successfulArchives: archives.filter((a) => a.status === ArchiveExportStatus.SUCCESS).length,
      failedOrPendingArchives: archives.filter((a) => a.status !== ArchiveExportStatus.SUCCESS).length,
    },
    byDepartment,
    byPassingOutYear,
    archives,
  };
}

/**
 * Student self-service view of their own clearance status only.
 */
export async function getMyClearanceStatus(userId: string) {
  const eligibility = await checkStudentClearanceEligibility(userId);
  return {
    enrollmentNumber: eligibility.student.enrollmentNumber,
    fullName: eligibility.student.fullName,
    isArchived: eligibility.student.isArchived,
    passingOutYear: eligibility.student.passingOutYear,
    eligibleForClearance: eligibility.eligibleForClearance,
    blockingReasons: eligibility.blockingReasons,
    clearanceRecord: eligibility.existingClearance
      ? {
          passingOutYear: eligibility.existingClearance.passingOutYear,
          clearanceDate: eligibility.existingClearance.clearanceDate,
          status: eligibility.existingClearance.status,
          outstandingDuesStatus: eligibility.existingClearance.outstandingDuesStatus,
          remarks: eligibility.existingClearance.remarks,
        }
      : null,
  };
}
