import { z } from "zod";
import { BookCondition } from "../index";

export const issueBookSchema = z.object({
  copyCode: z.string().trim().min(1, "Book Copy ID or barcode is required"),
  borrowerIdentifier: z
    .string()
    .trim()
    .min(1, "Student ID, Enrollment No., Faculty ID, or Email is required"),
  notes: z.string().trim().max(300).optional(),
});

export const returnBookSchema = z.object({
  copyCode: z.string().trim().min(1, "Book Copy ID or barcode is required"),
  conditionOnReturn: z.nativeEnum(BookCondition).default(BookCondition.GOOD),
  remarks: z.string().trim().max(300).optional(),
});

export const createReservationSchema = z.object({
  catalogId: z.string().min(1, "Book catalog ID is required"),
  notes: z.string().trim().max(200).optional(),
});

export const recordFinePaymentSchema = z.object({
  amount: z.coerce.number().positive("Payment amount must be greater than 0"),
  method: z.enum(["CASH", "UPI", "CARD", "NET_BANKING", "WAIVER"]).default("CASH"),
  referenceNo: z.string().trim().max(100).optional(),
});

export const createAnnouncementSchema = z.object({
  title: z.string().trim().min(3, "Title is required").max(150),
  content: z.string().trim().min(5, "Content is required").max(2000),
  isPinned: z.boolean().default(false),
});

export type IssueBookInput = z.infer<typeof issueBookSchema>;
export type ReturnBookInput = z.infer<typeof returnBookSchema>;
export type CreateReservationInput = z.infer<typeof createReservationSchema>;
export type RecordFinePaymentInput = z.infer<typeof recordFinePaymentSchema>;
export type CreateAnnouncementInput = z.infer<typeof createAnnouncementSchema>;
