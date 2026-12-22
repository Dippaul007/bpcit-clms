import { BookCondition, CopyStatus, Prisma } from "@prisma/client";
import type {
  AddCopiesInput,
  CreateBookCatalogInput,
  UpdateBookCatalogInput,
  UpdateCopyStatusInput,
} from "@bpcit-clms/shared";
import { prisma } from "../config/prisma";
import { ApiError } from "../utils/apiError";
import { generateCatalogCode, generateCopyCodes, generateDepartmentCopyCodes } from "./idGenerator.service";
import { recordAuditLog } from "./audit.service";

export interface BookSearchQuery {
  q?: string;
  departmentId?: string;
  categoryId?: string;
  semester?: number;
  availableOnly?: boolean;
  page?: number;
  limit?: number;
  sortBy?: "title" | "newest" | "publicationYear" | "relevance";
}

export async function searchBooks(query: BookSearchQuery) {
  const page = Math.max(1, query.page ?? 1);
  const limit = Math.min(50, Math.max(1, query.limit ?? 12));
  const skip = (page - 1) * limit;

  const where: Prisma.BookCatalogWhereInput = {
    deletedAt: null,
    ...(query.departmentId ? { departmentId: query.departmentId } : {}),
    ...(query.semester ? { semesters: { has: query.semester } } : {}),
    ...(query.categoryId
      ? { categories: { some: { categoryId: query.categoryId } } }
      : {}),
    ...(query.availableOnly
      ? { copies: { some: { status: CopyStatus.AVAILABLE, retiredAt: null } } }
      : {}),
  };

  if (query.q && query.q.trim().length > 0) {
    const term = query.q.trim();
    where.OR = [
      { title: { contains: term, mode: "insensitive" } },
      { subject: { contains: term, mode: "insensitive" } },
      { isbn10: { contains: term, mode: "insensitive" } },
      { isbn13: { contains: term, mode: "insensitive" } },
      { catalogCode: { contains: term, mode: "insensitive" } },
      { authors: { some: { author: { name: { contains: term, mode: "insensitive" } } } } },
      { publisher: { name: { contains: term, mode: "insensitive" } } },
      { department: { code: { contains: term, mode: "insensitive" } } },
      { department: { name: { contains: term, mode: "insensitive" } } },
      { keywords: { has: term } },
      { copies: { some: { copyCode: { contains: term, mode: "insensitive" } } } },
      { copies: { some: { barcodeValue: { contains: term, mode: "insensitive" } } } },
    ];
  }

  const orderBy: Prisma.BookCatalogOrderByWithRelationInput =
    query.sortBy === "title"
      ? { title: "asc" }
      : query.sortBy === "publicationYear"
      ? { publicationYear: "desc" }
      : { createdAt: "desc" };

  const [total, books] = await Promise.all([
    prisma.bookCatalog.count({ where }),
    prisma.bookCatalog.findMany({
      where,
      skip,
      take: limit,
      orderBy,
      include: {
        publisher: { select: { id: true, name: true } },
        department: { select: { id: true, code: true, name: true } },
        defaultShelf: { select: { id: true, code: true, rackNumber: true, floor: true } },
        authors: {
          include: { author: { select: { id: true, name: true } } },
        },
        categories: {
          include: { category: { select: { id: true, name: true, slug: true } } },
        },
        copies: {
          where: { retiredAt: null },
          select: { id: true, status: true },
        },
      },
    }),
  ]);

  const items = books.map((book) => {
    const totalCopies = book.copies.length;
    const availableCopies = book.copies.filter((c) => c.status === CopyStatus.AVAILABLE).length;
    const issuedCopies = book.copies.filter((c) => c.status === CopyStatus.ISSUED).length;
    const reservedCopies = book.copies.filter((c) => c.status === CopyStatus.RESERVED).length;

    const { copies: _copies, ...rest } = book;
    return {
      ...rest,
      inventory: {
        totalCopies,
        availableCopies,
        issuedCopies,
        reservedCopies,
      },
    };
  });

  return {
    items,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getBookDetails(catalogId: string) {
  const book = await prisma.bookCatalog.findFirst({
    where: { id: catalogId, deletedAt: null },
    include: {
      publisher: true,
      department: true,
      defaultShelf: { include: { branch: true } },
      authors: { include: { author: true } },
      categories: { include: { category: true } },
      copies: {
        where: { retiredAt: null },
        orderBy: { copyCode: "asc" },
        include: {
          branch: { select: { id: true, code: true, name: true } },
          shelf: { select: { id: true, code: true, rackNumber: true, floor: true } },
        },
      },
    },
  });

  if (!book) {
    throw ApiError.notFound("Book catalog record not found");
  }

  return book;
}

export async function createBookCatalog(input: CreateBookCatalogInput, actorId: string) {
  if (input.isbn10) {
    const dup10 = await prisma.bookCatalog.findUnique({ where: { isbn10: input.isbn10 } });
    if (dup10) throw ApiError.conflict(`ISBN-10 ${input.isbn10} already exists in catalog`);
  }
  if (input.isbn13) {
    const dup13 = await prisma.bookCatalog.findUnique({ where: { isbn13: input.isbn13 } });
    if (dup13) throw ApiError.conflict(`ISBN-13 ${input.isbn13} already exists in catalog`);
  }

  const created = await prisma.$transaction(async (tx) => {
    const catalogCode = await generateCatalogCode(tx);

    const book = await tx.bookCatalog.create({
      data: {
        catalogCode,
        title: input.title,
        subtitle: input.subtitle,
        isbn10: input.isbn10 || null,
        isbn13: input.isbn13 || null,
        edition: input.edition,
        publicationYear: input.publicationYear,
        language: input.language,
        subject: input.subject,
        semesters: input.semesters ?? [],
        keywords: input.keywords ?? [],
        description: input.description,
        pageCount: input.pageCount,
        publisherId: input.publisherId || null,
        departmentId: input.departmentId || null,
        defaultShelfId: input.defaultShelfId || null,
        authors: {
          create: input.authorIds.map((authorId, idx) => ({
            authorId,
            isPrimary: idx === 0,
          })),
        },
        categories: {
          create: input.categoryIds.map((categoryId) => ({ categoryId })),
        },
      },
    });

    if (input.initialCopies && input.initialCopies.quantity > 0) {
      let codes: string[];
      if (input.departmentId) {
        const dept = await tx.department.findUnique({
          where: { id: input.departmentId },
          select: { code: true },
        });
        codes = dept
          ? await generateDepartmentCopyCodes(tx, dept.code, input.initialCopies.quantity)
          : await generateCopyCodes(tx, input.initialCopies.quantity);
      } else {
        codes = await generateCopyCodes(tx, input.initialCopies.quantity);
      }
      for (const copyCode of codes) {
        await tx.bookCopy.create({
          data: {
            copyCode,
            barcodeValue: copyCode,
            qrCodeValue: JSON.stringify({ copyCode, catalogCode: book.catalogCode }),
            catalogId: book.id,
            branchId: input.initialCopies.branchId,
            shelfId: input.initialCopies.shelfId || input.defaultShelfId || null,
            status: CopyStatus.AVAILABLE,
            condition: input.initialCopies.condition as BookCondition,
            purchasePrice: input.initialCopies.purchasePrice ?? null,
          },
        });
      }
    }

    return book;
  });

  await recordAuditLog({
    actorId,
    action: "BOOK_CATALOG_CREATED",
    entityType: "BookCatalog",
    entityId: created.id,
    details: { catalogCode: created.catalogCode, title: created.title },
  });

  return getBookDetails(created.id);
}

export async function updateBookCatalog(
  catalogId: string,
  input: UpdateBookCatalogInput,
  actorId: string
) {
  const existing = await prisma.bookCatalog.findFirst({
    where: { id: catalogId, deletedAt: null },
  });
  if (!existing) throw ApiError.notFound("Book catalog record not found");

  await prisma.$transaction(async (tx) => {
    await tx.bookCatalog.update({
      where: { id: catalogId },
      data: {
        title: input.title,
        subtitle: input.subtitle,
        isbn10: input.isbn10 === "" ? null : input.isbn10,
        isbn13: input.isbn13 === "" ? null : input.isbn13,
        edition: input.edition,
        publicationYear: input.publicationYear,
        language: input.language,
        subject: input.subject,
        semesters: input.semesters ?? [],
        keywords: input.keywords ?? [],
        description: input.description,
        pageCount: input.pageCount,
        publisherId: input.publisherId,
        departmentId: input.departmentId,
        defaultShelfId: input.defaultShelfId,
      },
    });

    if (input.authorIds) {
      await tx.bookAuthor.deleteMany({ where: { bookId: catalogId } });
      await tx.bookAuthor.createMany({
        data: input.authorIds.map((authorId, idx) => ({
          bookId: catalogId,
          authorId,
          isPrimary: idx === 0,
        })),
      });
    }

    if (input.categoryIds) {
      await tx.bookCategory.deleteMany({ where: { bookId: catalogId } });
      await tx.bookCategory.createMany({
        data: input.categoryIds.map((categoryId) => ({
          bookId: catalogId,
          categoryId,
        })),
      });
    }
  });

  await recordAuditLog({
    actorId,
    action: "BOOK_CATALOG_UPDATED",
    entityType: "BookCatalog",
    entityId: catalogId,
  });

  return getBookDetails(catalogId);
}

export async function addCopiesToCatalog(
  catalogId: string,
  input: AddCopiesInput,
  actorId: string
) {
  const book = await prisma.bookCatalog.findFirst({
    where: { id: catalogId, deletedAt: null },
    include: { department: { select: { code: true } } },
  });
  if (!book) throw ApiError.notFound("Book catalog record not found");

  const createdCopies = await prisma.$transaction(async (tx) => {
    const codes = book.department?.code
      ? await generateDepartmentCopyCodes(tx, book.department.code, input.quantity)
      : await generateCopyCodes(tx, input.quantity);
    const copies = [];
    for (const copyCode of codes) {
      const copy = await tx.bookCopy.create({
        data: {
          copyCode,
          barcodeValue: copyCode,
          qrCodeValue: JSON.stringify({ copyCode, catalogCode: book.catalogCode }),
          catalogId: book.id,
          branchId: input.branchId,
          shelfId: input.shelfId || book.defaultShelfId || null,
          status: CopyStatus.AVAILABLE,
          condition: input.condition as BookCondition,
          purchasePrice: input.purchasePrice ?? null,
          notes: input.notes,
        },
      });
      copies.push(copy);
    }
    return copies;
  });

  await recordAuditLog({
    actorId,
    action: "BOOK_COPIES_ADDED",
    entityType: "BookCatalog",
    entityId: catalogId,
    details: { count: createdCopies.length, copyCodes: createdCopies.map((c) => c.copyCode) },
  });

  return createdCopies;
}

export async function updateCopyStatus(
  copyId: string,
  input: UpdateCopyStatusInput,
  actorId: string
) {
  const copy = await prisma.bookCopy.findUnique({ where: { id: copyId } });
  if (!copy || copy.retiredAt) throw ApiError.notFound("Book copy not found");

  if (copy.status === CopyStatus.ISSUED && input.status === CopyStatus.AVAILABLE) {
    throw ApiError.badRequest("Cannot manually mark an issued copy as AVAILABLE; use the Return workflow.");
  }

  const updated = await prisma.$transaction(async (tx) => {
    const res = await tx.bookCopy.update({
      where: { id: copyId },
      data: {
        status: input.status as CopyStatus,
        condition: (input.condition as BookCondition) ?? copy.condition,
        shelfId: input.shelfId ?? copy.shelfId,
        notes: input.notes ?? copy.notes,
        ...(input.status === CopyStatus.RETIRED ? { retiredAt: new Date() } : {}),
      },
    });

    if (input.status === CopyStatus.DAMAGED) {
      await tx.damagedBook.create({
        data: {
          copyId: copy.id,
          reportedById: actorId,
          severity: BookCondition.DAMAGED,
          description: input.damageDescription || "Marked damaged during inventory check",
        },
      });
    }

    if (input.status === CopyStatus.LOST) {
      await tx.lostBook.create({
        data: {
          copyId: copy.id,
          replacementCost: input.replacementCost ?? Number(copy.purchasePrice ?? 500),
          notes: input.notes || "Marked lost in inventory",
        },
      });
    }

    return res;
  });

  await recordAuditLog({
    actorId,
    action: "BOOK_COPY_STATUS_UPDATED",
    entityType: "BookCopy",
    entityId: copyId,
    details: { copyCode: copy.copyCode, newStatus: input.status },
  });

  return updated;
}

export async function softDeleteBookCatalog(catalogId: string, actorId: string) {
  const activeCopies = await prisma.bookCopy.count({
    where: {
      catalogId,
      status: { in: [CopyStatus.ISSUED, CopyStatus.RESERVED] },
      retiredAt: null,
    },
  });

  if (activeCopies > 0) {
    throw ApiError.badRequest(
      "Cannot archive this book while copies are currently issued or reserved."
    );
  }

  await prisma.bookCatalog.update({
    where: { id: catalogId },
    data: { deletedAt: new Date() },
  });

  await recordAuditLog({
    actorId,
    action: "BOOK_CATALOG_ARCHIVED",
    entityType: "BookCatalog",
    entityId: catalogId,
  });
}

/**
 * Instant search suggestions (Amazon/Flipkart-style) across titles, authors, subjects, and copy IDs.
 */
export async function suggestBooks(rawQuery: string, limit = 8) {
  const q = rawQuery.trim();
  if (q.length < 2) return [];

  const books = await prisma.bookCatalog.findMany({
    where: {
      deletedAt: null,
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { subject: { contains: q, mode: "insensitive" } },
        { isbn13: { contains: q, mode: "insensitive" } },
        { authors: { some: { author: { name: { contains: q, mode: "insensitive" } } } } },
        { copies: { some: { copyCode: { contains: q, mode: "insensitive" } } } },
      ],
    },
    take: Math.min(12, Math.max(1, limit)),
    select: {
      id: true,
      catalogCode: true,
      title: true,
      subject: true,
      semesters: true,
      department: { select: { code: true, name: true } },
      authors: { include: { author: { select: { name: true } } } },
      copies: {
        where: { retiredAt: null, status: CopyStatus.AVAILABLE },
        select: { id: true },
      },
    },
  });

  return books.map((b) => ({
    id: b.id,
    catalogCode: b.catalogCode,
    title: b.title,
    subject: b.subject,
    semesters: b.semesters,
    department: b.department,
    authors: b.authors.map((a) => a.author.name),
    availableCopies: b.copies.length,
  }));
}
