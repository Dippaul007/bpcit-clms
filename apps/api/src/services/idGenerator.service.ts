import { Prisma } from "@prisma/client";
import { env } from "../config/env";

export function formatCatalogCode(num: number): string {
  return `BOOK-${String(num).padStart(6, "0")}`;
}

export function formatCopyCode(year: number, num: number): string {
  return `${env.INSTITUTION_CODE}-${year}-${String(num).padStart(6, "0")}`;
}

export function formatDepartmentCopyCode(departmentCode: string, num: number): string {
  const prefix = departmentCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  return `${prefix}${String(num).padStart(6, "0")}`;
}

/**
 * Permanent library enrollment number format:
 * DEPARTMENT-ADMISSION_YEAR-ORIGINAL_ADMISSION_SEMESTER-CLASS_ROLL
 * Example: CSE-2024-03-015
 */
export function generateStudentEnrollmentNumber(
  departmentCode: string,
  admissionYear: number,
  admissionSemester: number,
  classRollNumber: string
): string {
  const dept = departmentCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  const year = String(admissionYear).slice(-4);
  const sem = String(admissionSemester).padStart(2, "0");
  const roll = classRollNumber.trim().replace(/^0+(?=\d)/, "").padStart(3, "0");
  return `${dept}-${year}-${sem}-${roll}`;
}

/**
 * Generates a collision-safe, monotonically increasing catalog code inside a transaction.
 */
export async function generateCatalogCode(tx: Prisma.TransactionClient): Promise<string> {
  const seq = await tx.catalogIdSequence.upsert({
    where: { id: 1 },
    update: { lastNumber: { increment: 1 } },
    create: { id: 1, lastNumber: 1 },
  });
  return formatCatalogCode(seq.lastNumber);
}

/**
 * Generates N collision-safe physical copy codes inside a transaction.
 * Never reuses retired or deleted IDs.
 */
export async function generateCopyCodes(
  tx: Prisma.TransactionClient,
  quantity: number
): Promise<string[]> {
  const year = new Date().getFullYear();

  const existing = await tx.copyIdSequence.findUnique({ where: { year } });
  let startNumber: number;

  if (!existing) {
    await tx.copyIdSequence.create({
      data: { year, lastNumber: quantity },
    });
    startNumber = 1;
  } else {
    const updated = await tx.copyIdSequence.update({
      where: { year },
      data: { lastNumber: { increment: quantity } },
    });
    startNumber = updated.lastNumber - quantity + 1;
  }

  const codes: string[] = [];
  for (let i = 0; i < quantity; i++) {
    codes.push(formatCopyCode(year, startNumber + i));
  }
  return codes;
}

/**
 * Atomically generates N department-wise physical copy IDs (e.g., CSE000001, CSE000002, CE000001).
 * Uses DepartmentCopySequence inside the caller's transaction so concurrent additions never collide
 * and previously assigned IDs are never reused.
 */
export async function generateDepartmentCopyCodes(
  tx: Prisma.TransactionClient,
  departmentCode: string,
  quantity: number
): Promise<string[]> {
  const normalizedCode = departmentCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!normalizedCode) {
    return generateCopyCodes(tx, quantity);
  }

  const existing = await tx.departmentCopySequence.findUnique({
    where: { departmentCode: normalizedCode },
  });

  let startNumber: number;
  if (!existing) {
    await tx.departmentCopySequence.create({
      data: { departmentCode: normalizedCode, lastNumber: quantity },
    });
    startNumber = 1;
  } else {
    const updated = await tx.departmentCopySequence.update({
      where: { departmentCode: normalizedCode },
      data: { lastNumber: { increment: quantity } },
    });
    startNumber = updated.lastNumber - quantity + 1;
  }

  const codes: string[] = [];
  for (let i = 0; i < quantity; i++) {
    codes.push(formatDepartmentCopyCode(normalizedCode, startNumber + i));
  }
  return codes;
}
