import type { Prisma } from "@/generated/prisma/client";

type AuditClient = Pick<Prisma.TransactionClient, "auditLog">;

export interface AuditEntry {
  tenantId?: string | null;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonValue;
}

/** Append-only. Pass the transaction client so the log commits with the change it describes. */
export async function writeAudit(client: AuditClient, entry: AuditEntry) {
  await client.auditLog.create({
    data: {
      tenantId: entry.tenantId ?? null,
      actorUserId: entry.actorUserId ?? null,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId ?? null,
      metadata: entry.metadata,
    },
  });
}
