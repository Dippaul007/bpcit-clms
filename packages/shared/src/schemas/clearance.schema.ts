import { z } from "zod";

export const completeClearanceSchema = z.object({
  studentId: z.string().min(1, "Student ID is required"),
  passingOutYear: z.coerce
    .number()
    .int()
    .min(2000, "Invalid passing-out year")
    .max(2100, "Invalid passing-out year"),
  clearanceDate: z.string().min(1, "Actual clearance date is required"),
  batch: z.string().trim().max(40).optional(),
  finalSemester: z.coerce.number().int().min(1).max(8).optional(),
  remarks: z.string().trim().max(1000).optional(),
  allowException: z.boolean().optional().default(false),
  exceptionReason: z.string().trim().max(500).optional(),
  disableStudentLogin: z.boolean().optional().default(true),
});

export const updateClearanceSchema = z.object({
  passingOutYear: z.coerce.number().int().min(2000).max(2100).optional(),
  clearanceDate: z.string().optional(),
  batch: z.string().trim().max(40).optional(),
  finalSemester: z.coerce.number().int().min(1).max(8).optional(),
  remarks: z.string().trim().max(1000).optional(),
  correctionReason: z.string().trim().min(3, "Correction reason is required").max(500),
});

export const reactivateStudentSchema = z.object({
  reason: z.string().trim().min(3, "Reactivation reason is required").max(500),
});

export type CompleteClearanceInput = z.infer<typeof completeClearanceSchema>;
export type UpdateClearanceInput = z.infer<typeof updateClearanceSchema>;
export type ReactivateStudentInput = z.infer<typeof reactivateStudentSchema>;
