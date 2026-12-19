import { prisma } from "../config/prisma";

interface AuditLogParams {
  actorId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  ipAddress?: string;
  userAgent?: string;
  details?: Record<string, unknown>;
}

export async function recordAuditLog(params: AuditLogParams): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: params.actorId,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId,
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        details: params.details ? (params.details as object) : undefined,
      },
    });
  } catch (err) {
    // Audit logging should never crash a primary operation, but must be logged
    console.error("[AuditLog Error]:", err);
  }
}
