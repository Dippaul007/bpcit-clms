import { z } from "zod";
import { BookCondition, CopyStatus } from "../enums";

export const createBookCatalogSchema = z.object({
  title: z.string().trim().min(1, "Book title is required").max(250),
  subtitle: z.string().trim().max(250).optional(),
  isbn10: z.string().trim().max(20).optional().or(z.literal("")),
  isbn13: z.string().trim().max(20).optional().or(z.literal("")),
  edition: z.string().trim().max(50).optional(),
  publicationYear: z.coerce.number().int().min(1800).max(2100).optional(),
  language: z.string().trim().default("English"),
  subject: z.string().trim().max(150).optional(),
  description: z.string().trim().max(2000).optional(),
  pageCount: z.coerce.number().int().min(1).optional(),
  publisherId: z.string().optional(),
  departmentId: z.string().optional(),
  defaultShelfId: z.string().optional(),
  // Multi-semester support (Semester 1 through 8) without duplicating catalog records
  semesters: z.array(z.coerce.number().int().min(1).max(8)).default([]),
  keywords: z.array(z.string().trim().min(1).max(60)).default([]),
  authorIds: z.array(z.string()).min(1, "At least one author is required"),
  categoryIds: z.array(z.string()).default([]),
  initialCopies: z
    .object({
      quantity: z.coerce.number().int().min(0).max(100).default(1),
      branchId: z.string().min(1),
      shelfId: z.string().optional(),
      purchasePrice: z.coerce.number().min(0).optional(),
      condition: z.nativeEnum(BookCondition).default(BookCondition.NEW),
    })
    .optional(),
});

export const updateBookCatalogSchema = createBookCatalogSchema.partial().omit({
  initialCopies: true,
});

export const addCopiesSchema = z.object({
  quantity: z.coerce.number().int().min(1, "Quantity must be at least 1").max(100),
  branchId: z.string().min(1, "Library branch is required"),
  shelfId: z.string().optional(),
  purchasePrice: z.coerce.number().min(0).optional(),
  condition: z.nativeEnum(BookCondition).default(BookCondition.NEW),
  notes: z.string().trim().max(300).optional(),
});

export const updateCopyStatusSchema = z.object({
  status: z.nativeEnum(CopyStatus),
  condition: z.nativeEnum(BookCondition).optional(),
  shelfId: z.string().optional(),
  notes: z.string().trim().max(500).optional(),
  damageDescription: z.string().trim().max(500).optional(),
  replacementCost: z.coerce.number().min(0).optional(),
});

export const createMetadataNameSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(150),
});

export type CreateBookCatalogInput = z.infer<typeof createBookCatalogSchema>;
export type UpdateBookCatalogInput = z.infer<typeof updateBookCatalogSchema>;
export type AddCopiesInput = z.infer<typeof addCopiesSchema>;
export type UpdateCopyStatusInput = z.infer<typeof updateCopyStatusSchema>;
