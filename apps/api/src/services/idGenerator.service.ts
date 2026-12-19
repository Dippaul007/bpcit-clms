import { Prisma } from "@prisma/client";
import { env } from "../config/env";

export function formatCatalogCode(num: number): string {
  return `BOOK-${String(num).padStart(6, "0")}`;
}

export function formatCopyCode(year: number, num: number): string {
  return `${env.INSTITUTION_CODE}-${year}-${String(num).padStart(6, "0")}`;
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
