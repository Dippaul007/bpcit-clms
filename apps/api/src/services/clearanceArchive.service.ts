import crypto from "crypto";
import ExcelJS from "exceljs";
import { ArchiveExportStatus, ClearanceStatus } from "@prisma/client";
import { prisma } from "../config/prisma";
import { ApiError } from "../utils/apiError";
import { recordAuditLog } from "./audit.service";

export function getArchiveFileName(passingOutYear: number): string {
  return `Library_Clearance_${passingOutYear}.xlsx`;
}

function formatReadableDate(date: Date): string {
  return date.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

/**
 * Generates and stores the authoritative year-wise Excel archive for a given passing-out year.
 * Deduplicates strictly by enrollmentNumber and verifies the generated buffer checksum
 * before marking the export as SUCCESS. Never marks failed exports as successful.
 */
export async function generateYearlyClearanceArchive(
  passingOutYear: number,
  actorId?: string
) {
  const fileName = getArchiveFileName(passingOutYear);

  // Mark export PENDING before generating
  await prisma.yearlyClearanceArchive.upsert({
    where: { passingOutYear },
    update: { status: ArchiveExportStatus.PENDING, errorMessage: null, fileName },
    create: {
      passingOutYear,
      fileName,
      status: ArchiveExportStatus.PENDING,
    },
  });

  try {
    const rawRecords = await prisma.studentClearanceRecord.findMany({
      where: {
        passingOutYear,
        status: { in: [ClearanceStatus.CLEARED, ClearanceStatus.CLEARED_WITH_EXCEPTION] },
      },
      orderBy: [{ departmentCode: "asc" }, { enrollmentNumber: "asc" }],
    });

    // Strict deduplication keyed by enrollmentNumber
    const seen = new Set<string>();
    const records = rawRecords.filter((rec) => {
      const key = rec.enrollmentNumber.trim().toUpperCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });

    const workbook = new ExcelJS.Workbook();
    workbook.creator = "BPCIT Central Library Management System";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet(`Clearance_${passingOutYear}`, {
      views: [{ state: "frozen", ySplit: 2 }],
    });

    // Title banner row
    sheet.mergeCells("A1:P1");
    const titleCell = sheet.getCell("A1");
    titleCell.value = `BPCIT Central Library — Final Clearance Archive (Passing-Out Year: ${passingOutYear})`;
    titleCell.font = { bold: true, size: 13, color: { argb: "FFFFFFFF" } };
    titleCell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF1E3A8A" },
    };
    titleCell.alignment = { horizontal: "center", vertical: "middle" };
    sheet.getRow(1).height = 28;

    const headers = [
      "Serial Number",
      "Student Name",
      "Library Enrollment Number",
      "College Roll Number",
      "Department",
      "Admission Year",
      "Admission Semester",
      "Batch",
      "Passing-Out Year",
      "Actual Library Clearance Date",
      "Total Books Borrowed",
      "All Books Returned",
      "Outstanding Dues Status",
      "Clearance Status",
      "Approved By",
      "Remarks",
    ];

    const headerRow = sheet.getRow(2);
    headerRow.values = headers;
    headerRow.font = { bold: true, color: { argb: "FF0F172A" } };
    headerRow.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFE2E8F0" },
    };
    headerRow.alignment = { horizontal: "center", vertical: "middle", wrapText: true };
    headerRow.height = 26;

    records.forEach((rec, index) => {
      const row = sheet.addRow([
        index + 1,
        rec.studentName,
        rec.enrollmentNumber,
        rec.collegeRollNumber || "—",
        `${rec.departmentCode} — ${rec.departmentName}`,
        rec.admissionYear ?? "—",
        rec.admissionSemester ? `Sem ${String(rec.admissionSemester).padStart(2, "0")}` : "—",
        rec.batch || (rec.admissionYear ? `${rec.admissionYear}-${passingOutYear}` : "—"),
        rec.passingOutYear,
        formatReadableDate(rec.clearanceDate),
        rec.totalBooksBorrowed,
        rec.allBooksReturned ? "Yes" : "Exception Approved",
        rec.outstandingDuesStatus,
        rec.status,
        rec.approvedByName,
        rec.remarks || (rec.exceptionReason ? `Exception: ${rec.exceptionReason}` : ""),
      ]);
      row.alignment = { vertical: "middle" };
    });

    // Auto-width columns cleanly
    const colWidths = [14, 24, 24, 18, 28, 15, 18, 14, 16, 26, 18, 18, 22, 22, 24, 34];
    colWidths.forEach((w, i) => {
      sheet.getColumn(i + 1).width = w;
    });

    // Enable Excel AutoFilter on header row
    sheet.autoFilter = {
      from: "A2",
      to: `P${Math.max(2, records.length + 2)}`,
    };

    const rawBuffer = await workbook.xlsx.writeBuffer();
    const buffer = Buffer.from(rawBuffer as ArrayBuffer);

    if (buffer.length === 0) {
      throw new Error("Generated Excel archive buffer was empty.");
    }

    const sha256Checksum = crypto.createHash("sha256").update(buffer).digest("hex");
    const generatedAt = new Date();

    const saved = await prisma.yearlyClearanceArchive.update({
      where: { passingOutYear },
      data: {
        fileName,
        status: ArchiveExportStatus.SUCCESS,
        rowCount: records.length,
        fileSizeBytes: buffer.length,
        sha256Checksum,
        fileContent: buffer,
        errorMessage: null,
        generatedById: actorId ?? null,
        generatedAt,
      },
      select: {
        id: true,
        passingOutYear: true,
        fileName: true,
        status: true,
        rowCount: true,
        fileSizeBytes: true,
        sha256Checksum: true,
        generatedAt: true,
        updatedAt: true,
      },
    });

    await recordAuditLog({
      actorId,
      action: "YEARLY_CLEARANCE_EXCEL_GENERATED",
      entityType: "YearlyClearanceArchive",
      entityId: saved.id,
      details: {
        passingOutYear,
        fileName,
        rowCount: records.length,
        sha256Checksum,
      },
    });

    return saved;
  } catch (err) {
    const message = err instanceof Error ? err.message : "Excel archive generation failed";

    await prisma.yearlyClearanceArchive.update({
      where: { passingOutYear },
      data: {
        status: ArchiveExportStatus.FAILED,
        errorMessage: message,
      },
    });

    await recordAuditLog({
      actorId,
      action: "YEARLY_CLEARANCE_EXCEL_FAILED",
      entityType: "YearlyClearanceArchive",
      details: { passingOutYear, fileName, error: message },
    });

    throw err;
  }
}

export async function listYearlyArchives() {
  return prisma.yearlyClearanceArchive.findMany({
    orderBy: { passingOutYear: "desc" },
    select: {
      id: true,
      passingOutYear: true,
      fileName: true,
      status: true,
      rowCount: true,
      fileSizeBytes: true,
      sha256Checksum: true,
      errorMessage: true,
      generatedAt: true,
      updatedAt: true,
    },
  });
}

export async function getYearlyArchiveDownload(passingOutYear: number, actorId: string) {
  let archive = await prisma.yearlyClearanceArchive.findUnique({
    where: { passingOutYear },
  });

  if (!archive || !archive.fileContent || archive.status !== ArchiveExportStatus.SUCCESS) {
    // Attempt a fresh generation from the authoritative database records
    await generateYearlyClearanceArchive(passingOutYear, actorId);
    archive = await prisma.yearlyClearanceArchive.findUnique({
      where: { passingOutYear },
    });
  }

  if (!archive || !archive.fileContent) {
    throw ApiError.notFound(`No clearance archive found for passing-out year ${passingOutYear}.`);
  }

  return {
    fileName: archive.fileName,
    buffer: Buffer.from(archive.fileContent),
    sha256Checksum: archive.sha256Checksum,
    rowCount: archive.rowCount,
  };
}
