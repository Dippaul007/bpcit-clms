import { CopyStatus, NotificationType, ReservationStatus } from "@prisma/client";
import { prisma } from "../config/prisma";
import { ApiError } from "../utils/apiError";
import { getLibraryPolicies } from "./settings.service";
import { sendInAppNotification } from "./notification.service";
import { recordAuditLog } from "./audit.service";

export async function createReservation(userId: string, catalogId: string, notes?: string) {
  const book = await prisma.bookCatalog.findFirst({
    where: { id: catalogId, deletedAt: null },
  });
  if (!book) throw ApiError.notFound("Book not found");

  const existingActive = await prisma.reservation.findFirst({
    where: {
      userId,
      catalogId,
      status: {
        in: [
          ReservationStatus.PENDING,
          ReservationStatus.APPROVED,
          ReservationStatus.READY_FOR_PICKUP,
        ],
      },
    },
  });

  if (existingActive) {
    throw ApiError.conflict("You already have an active reservation for this book.");
  }

  const maxQueue = await prisma.reservation.aggregate({
    where: {
      catalogId,
      status: { in: [ReservationStatus.PENDING, ReservationStatus.APPROVED] },
    },
    _max: { queuePos: true },
  });

  const queuePos = (maxQueue._max.queuePos ?? 0) + 1;

  const reservation = await prisma.reservation.create({
    data: {
      catalogId,
      userId,
      queuePos,
      status: ReservationStatus.PENDING,
      notes,
    },
    include: {
      catalog: { select: { title: true, catalogCode: true } },
    },
  });

  await recordAuditLog({
    actorId: userId,
    action: "RESERVATION_CREATED",
    entityType: "Reservation",
    entityId: reservation.id,
  });

  return reservation;
}

export async function listReservations(params: { userId?: string; status?: ReservationStatus }) {
  return prisma.reservation.findMany({
    where: {
      ...(params.userId ? { userId: params.userId } : {}),
      ...(params.status ? { status: params.status } : {}),
    },
    orderBy: [{ createdAt: "desc" }],
    include: {
      catalog: { select: { id: true, title: true, catalogCode: true } },
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          studentProfile: { select: { studentCode: true, enrollmentNumber: true } },
        },
      },
    },
  });
}

export async function approveReservation(reservationId: string, actorId: string) {
  const policies = await getLibraryPolicies();
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: { catalog: true },
  });
  if (!reservation) throw ApiError.notFound("Reservation not found");
  if (reservation.status !== ReservationStatus.PENDING) {
    throw ApiError.badRequest("Only pending reservations can be approved");
  }

  const expiresAt = new Date(Date.now() + policies.reservationExpiryHours * 60 * 60 * 1000);

  const updated = await prisma.$transaction(async (tx) => {
    // If an available physical copy exists, hold it as RESERVED immediately
    const availableCopy = await tx.bookCopy.findFirst({
      where: { catalogId: reservation.catalogId, status: CopyStatus.AVAILABLE, retiredAt: null },
    });

    if (availableCopy) {
      await tx.bookCopy.update({
        where: { id: availableCopy.id },
        data: { status: CopyStatus.RESERVED },
      });
    }

    return tx.reservation.update({
      where: { id: reservationId },
      data: {
        status: availableCopy ? ReservationStatus.READY_FOR_PICKUP : ReservationStatus.APPROVED,
        approvedAt: new Date(),
        expiresAt: availableCopy ? expiresAt : null,
      },
    });
  });

  await sendInAppNotification({
    userId: reservation.userId,
    type: NotificationType.RESERVATION_READY,
    title: updated.status === ReservationStatus.READY_FOR_PICKUP
      ? "Book Ready for Pickup"
      : "Reservation Approved",
    message:
      updated.status === ReservationStatus.READY_FOR_PICKUP
        ? `Your reservation for "${reservation.catalog.title}" is ready for pickup at BPCIT Central Library.`
        : `Your reservation for "${reservation.catalog.title}" has been approved (Queue #${reservation.queuePos}).`,
  });

  await recordAuditLog({
    actorId,
    action: "RESERVATION_APPROVED",
    entityType: "Reservation",
    entityId: reservationId,
  });

  return updated;
}

export async function rejectOrCancelReservation(
  reservationId: string,
  actorId: string,
  action: "REJECTED" | "CANCELLED"
) {
  const reservation = await prisma.reservation.findUnique({ where: { id: reservationId } });
  if (!reservation) throw ApiError.notFound("Reservation not found");

  if (action === "CANCELLED" && reservation.userId !== actorId) {
    throw ApiError.forbidden("You can only cancel your own reservation");
  }

  const updated = await prisma.reservation.update({
    where: { id: reservationId },
    data: {
      status: action === "REJECTED" ? ReservationStatus.REJECTED : ReservationStatus.CANCELLED,
      cancelledAt: new Date(),
    },
  });

  await recordAuditLog({
    actorId,
    action: `RESERVATION_${action}`,
    entityType: "Reservation",
    entityId: reservationId,
  });

  return updated;
}
