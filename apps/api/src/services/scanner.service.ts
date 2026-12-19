import bwipjs from "bwip-js";
import QRCode from "qrcode";
import { BorrowStatus, CopyStatus } from "@prisma/client";
import { prisma } from "../config/prisma";
import { ApiError } from "../utils/apiError";

/**
 * Extracts the copyCode from either a plain barcode string ("BPCIT-2026-000001")
 * or a JSON QR payload ({"copyCode":"BPCIT-2026-000001","catalogCode":"BOOK-000001"}).
 */
export function parseScannedCode(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    throw ApiError.badRequest("Scanned code cannot be empty");
  }

  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed) as { copyCode?: string };
      if (parsed.copyCode && typeof parsed.copyCode === "string") {
        return parsed.copyCode.trim().toUpperCase();
      }
    } catch {
      throw ApiError.badRequest("Malformed QR code payload");
    }
  }

  return trimmed.toUpperCase();
}

export async function identifyCopyByScan(rawInput: string) {
  const code = parseScannedCode(rawInput);

  const copy = await prisma.bookCopy.findFirst({
    where: {
      OR: [{ copyCode: code }, { barcodeValue: code }],
    },
    include: {
      catalog: {
        include: {
          authors: { include: { author: { select: { name: true } } } },
          publisher: { select: { name: true } },
          department: { select: { code: true, name: true } },
        },
      },
      branch: { select: { code: true, name: true } },
      shelf: { select: { code: true, rackNumber: true, floor: true } },
      borrowTransactions: {
        where: { status: { in: [BorrowStatus.ACTIVE, BorrowStatus.OVERDUE] } },
        take: 1,
        include: {
          borrower: {
            select: {
              id: true,
              fullName: true,
              email: true,
              studentProfile: { select: { studentCode: true, enrollmentNumber: true } },
              facultyProfile: { select: { facultyCode: true } },
            },
          },
        },
      },
    },
  });

  if (!copy) {
    throw ApiError.notFound(`No physical book copy found matching "${code}"`);
  }

  const activeBorrow = copy.borrowTransactions[0] ?? null;
  let overdueDays = 0;
  if (activeBorrow && activeBorrow.dueDate < new Date()) {
    overdueDays = Math.ceil(
      (Date.now() - activeBorrow.dueDate.getTime()) / (1000 * 60 * 60 * 24)
    );
  }

  const canIssue = copy.status === CopyStatus.AVAILABLE && !copy.retiredAt;
  const canReturn = copy.status === CopyStatus.ISSUED && activeBorrow !== null;

  let blockReason: string | null = null;
  if (!canIssue && !canReturn) {
    blockReason = `This copy is currently marked as ${copy.status} and cannot be issued.`;
  }

  return {
    copy: {
      id: copy.id,
      copyCode: copy.copyCode,
      barcodeValue: copy.barcodeValue,
      status: copy.status,
      condition: copy.condition,
      branch: copy.branch,
      shelf: copy.shelf,
    },
    catalog: {
      id: copy.catalog.id,
      catalogCode: copy.catalog.catalogCode,
      title: copy.catalog.title,
      isbn13: copy.catalog.isbn13,
      edition: copy.catalog.edition,
      authors: copy.catalog.authors.map((a) => a.author.name),
      publisher: copy.catalog.publisher?.name ?? null,
      department: copy.catalog.department?.name ?? null,
    },
    activeBorrow: activeBorrow
      ? {
          id: activeBorrow.id,
          receiptCode: activeBorrow.receiptCode,
          issueDate: activeBorrow.issueDate,
          dueDate: activeBorrow.dueDate,
          overdueDays,
          borrower: activeBorrow.borrower,
        }
      : null,
    actions: {
      canIssue,
      canReturn,
      blockReason,
    },
  };
}

export function generateBarcodeSvg(copyCode: string): string {
  return bwipjs.toSVG({
    bcid: "code128",
    text: copyCode,
    scale: 2,
    height: 12,
    includetext: true,
    textxalign: "center",
    textsize: 9,
  });
}

export async function generateQrDataUrl(copyCode: string, catalogCode: string): Promise<string> {
  const payload = JSON.stringify({ copyCode, catalogCode });
  return QRCode.toDataURL(payload, {
    width: 140,
    margin: 1,
    errorCorrectionLevel: "M",
  });
}

export async function getPrintableLabelsForCatalog(catalogId: string) {
  const book = await prisma.bookCatalog.findFirst({
    where: { id: catalogId, deletedAt: null },
    include: {
      copies: {
        where: { retiredAt: null },
        orderBy: { copyCode: "asc" },
        include: {
          shelf: { select: { code: true, rackNumber: true } },
        },
      },
    },
  });

  if (!book) {
    throw ApiError.notFound("Book catalog record not found");
  }

  const labels = await Promise.all(
    book.copies.map(async (copy) => ({
      copyId: copy.id,
      copyCode: copy.copyCode,
      catalogCode: book.catalogCode,
      title: book.title,
      shelfCode: copy.shelf ? `${copy.shelf.code} (${copy.shelf.rackNumber})` : "Unassigned",
      barcodeSvg: generateBarcodeSvg(copy.copyCode),
      qrDataUrl: await generateQrDataUrl(copy.copyCode, book.catalogCode),
    }))
  );

  return {
    catalogCode: book.catalogCode,
    title: book.title,
    labels,
  };
}
