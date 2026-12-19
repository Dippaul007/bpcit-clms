import ExcelJS from "exceljs";
import PDFDocument from "pdfkit";
import { BorrowStatus, CopyStatus } from "@prisma/client";
import { prisma } from "../config/prisma";

export async function getAnalyticsOverview() {
  const [
    totalBooks,
    totalCopies,
    availableCopies,
    issuedCopies,
    reservedCopies,
    damagedCopies,
    lostCopies,
    totalStudents,
    activeBorrowers,
    overdueBooks,
    fineTotals,
    departments,
    popularBooksRaw,
  ] = await Promise.all([
    prisma.bookCatalog.count({ where: { deletedAt: null } }),
    prisma.bookCopy.count({ where: { retiredAt: null } }),
    prisma.bookCopy.count({ where: { status: CopyStatus.AVAILABLE, retiredAt: null } }),
    prisma.bookCopy.count({ where: { status: CopyStatus.ISSUED, retiredAt: null } }),
    prisma.bookCopy.count({ where: { status: CopyStatus.RESERVED, retiredAt: null } }),
    prisma.bookCopy.count({ where: { status: CopyStatus.DAMAGED, retiredAt: null } }),
    prisma.bookCopy.count({ where: { status: CopyStatus.LOST, retiredAt: null } }),
    prisma.studentProfile.count(),
    prisma.borrowTransaction.groupBy({
      by: ["borrowerId"],
      where: { status: { in: [BorrowStatus.ACTIVE, BorrowStatus.OVERDUE] } },
    }),
    prisma.borrowTransaction.count({
      where: {
        OR: [
          { status: BorrowStatus.OVERDUE },
          { status: BorrowStatus.ACTIVE, dueDate: { lt: new Date() } },
        ],
      },
    }),
    prisma.finePayment.aggregate({ _sum: { amount: true } }),
    prisma.department.findMany({
      include: {
        _count: { select: { books: true, students: true } },
      },
    }),
    prisma.bookCatalog.findMany({
      where: { deletedAt: null },
      take: 5,
      include: {
        copies: {
          include: { _count: { select: { borrowTransactions: true } } },
        },
      },
    }),
  ]);

  const popularBooks = popularBooksRaw
    .map((b) => ({
      catalogCode: b.catalogCode,
      title: b.title,
      borrowCount: b.copies.reduce((acc, c) => acc + c._count.borrowTransactions, 0),
    }))
    .sort((a, b) => b.borrowCount - a.borrowCount);

  return {
    inventory: {
      totalBooks,
      totalCopies,
      availableCopies,
      issuedCopies,
      reservedCopies,
      damagedCopies,
      lostCopies,
    },
    circulation: {
      totalStudents,
      activeBorrowers: activeBorrowers.length,
      overdueBooks,
      totalFineCollectedInr: Number(fineTotals._sum.amount ?? 0),
    },
    departmentUsage: departments.map((d) => ({
      code: d.code,
      name: d.name,
      bookTitles: d._count.books,
      students: d._count.students,
    })),
    popularBooks,
  };
}

export async function generateInventoryReport(format: "csv" | "xlsx" | "pdf"): Promise<Buffer> {
  const books = await prisma.bookCatalog.findMany({
    where: { deletedAt: null },
    orderBy: { catalogCode: "asc" },
    include: {
      department: { select: { code: true } },
      copies: { where: { retiredAt: null }, select: { status: true } },
    },
  });

  const rows = books.map((b) => ({
    catalogCode: b.catalogCode,
    title: b.title,
    isbn13: b.isbn13 ?? "",
    department: b.department?.code ?? "GEN",
    totalCopies: b.copies.length,
    available: b.copies.filter((c) => c.status === CopyStatus.AVAILABLE).length,
    issued: b.copies.filter((c) => c.status === CopyStatus.ISSUED).length,
  }));

  if (format === "csv") {
    const header = "CatalogCode,Title,ISBN13,Department,TotalCopies,Available,Issued";
    const lines = rows.map(
      (r) =>
        `"${r.catalogCode}","${r.title.replace(/"/g, '""')}","${r.isbn13}","${r.department}",${r.totalCopies},${r.available},${r.issued}`
    );
    return Buffer.from([header, ...lines].join("\n"), "utf-8");
  }

  if (format === "xlsx") {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet("BPCIT Inventory");
    ws.columns = [
      { header: "Catalog Code", key: "catalogCode", width: 16 },
      { header: "Title", key: "title", width: 40 },
      { header: "ISBN-13", key: "isbn13", width: 18 },
      { header: "Department", key: "department", width: 14 },
      { header: "Total Copies", key: "totalCopies", width: 14 },
      { header: "Available", key: "available", width: 12 },
      { header: "Issued", key: "issued", width: 12 },
    ];
    ws.addRows(rows);
    const arrayBuffer = await wb.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer);
  }

  // PDF export
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 40, size: "A4" });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    doc.fontSize(16).text("Bipradas Pal Chowdhury Institute of Technology", { align: "center" });
    doc.fontSize(12).text("Central Library — Inventory Report", { align: "center" });
    doc.moveDown();

    rows.forEach((r) => {
      doc
        .fontSize(10)
        .text(
          `${r.catalogCode} | ${r.title} (${r.department}) — Avail: ${r.available}/${r.totalCopies}`
        );
    });

    doc.end();
  });
}
