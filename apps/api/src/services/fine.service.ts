import { FineStatus, NotificationType, PaymentMethod } from "@prisma/client";
import type { RecordFinePaymentInput } from "@bpcit-clms/shared";
import { prisma } from "../config/prisma";
import { ApiError } from "../utils/apiError";
import { sendInAppNotification } from "./notification.service";
import { recordAuditLog } from "./audit.service";

export async function listFines(params: { userId?: string; status?: FineStatus }) {
  return prisma.fineRecord.findMany({
    where: {
      ...(params.userId ? { userId: params.userId } : {}),
      ...(params.status ? { status: params.status } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          studentProfile: { select: { studentCode: true, enrollmentNumber: true } },
        },
      },
      payments: { orderBy: { paidAt: "desc" } },
    },
  });
}

export async function recordFinePayment(
  fineId: string,
  input: RecordFinePaymentInput,
  receiverId: string
) {
  const result = await prisma.$transaction(async (tx) => {
    const fine = await tx.fineRecord.findUnique({ where: { id: fineId } });
    if (!fine) throw ApiError.notFound("Fine record not found");

    if (fine.status === FineStatus.PAID || fine.status === FineStatus.WAIVED) {
      throw ApiError.badRequest(`This fine is already ${fine.status.toLowerCase()}`);
    }

    const totalAmount = Number(fine.amount);
    const alreadyPaid = Number(fine.paidAmount);
    const remaining = totalAmount - alreadyPaid;

    if (input.amount > remaining + 0.001) {
      throw ApiError.badRequest(
        `Payment amount (₹${input.amount}) exceeds remaining balance (₹${remaining.toFixed(2)})`
      );
    }

    const receiptNumber = `FIN-${new Date().getFullYear()}-${Math.floor(
      100000 + Math.random() * 900000
    )}`;

    const payment = await tx.finePayment.create({
      data: {
        receiptNumber,
        fineId: fine.id,
        receivedById: receiverId,
        amount: input.amount,
        method: input.method as PaymentMethod,
        referenceNo: input.referenceNo,
      },
    });

    const newPaidAmount = alreadyPaid + input.amount;
    const newStatus =
      newPaidAmount >= totalAmount - 0.001
        ? FineStatus.PAID
        : FineStatus.PARTIALLY_PAID;

    const updatedFine = await tx.fineRecord.update({
      where: { id: fine.id },
      data: {
        paidAmount: newPaidAmount,
        status: newStatus,
      },
    });

    return { payment, updatedFine, userId: fine.userId };
  });

  await sendInAppNotification({
    userId: result.userId,
    type: NotificationType.FINE_PAYMENT,
    title: "Fine Payment Receipt",
    message: `Payment of ₹${input.amount.toFixed(2)} received (${input.method}). Receipt: ${result.payment.receiptNumber}.`,
  });

  await recordAuditLog({
    actorId: receiverId,
    action: "FINE_PAYMENT_RECORDED",
    entityType: "FinePayment",
    entityId: result.payment.id,
    details: { fineId, amount: input.amount, receiptNumber: result.payment.receiptNumber },
  });

  return result;
}

export async function waiveFine(fineId: string, actorId: string) {
  const fine = await prisma.fineRecord.findUnique({ where: { id: fineId } });
  if (!fine) throw ApiError.notFound("Fine record not found");

  const updated = await prisma.fineRecord.update({
    where: { id: fineId },
    data: { status: FineStatus.WAIVED },
  });

  await recordAuditLog({
    actorId,
    action: "FINE_WAIVED",
    entityType: "FineRecord",
    entityId: fineId,
  });

  return updated;
}
