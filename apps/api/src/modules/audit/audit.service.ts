import { Injectable } from '@nestjs/common';
import { type Prisma } from '@prisma/client';
import { RequestContext } from '../../common/context/request-context';
import { PrismaService } from '../../infra/prisma/prisma.service';

export interface AuditEntry {
  organizationId?: string | null;
  actorUserId?: string | null;
  /** Action au format « domaine.verbe », ex. « member.role_changed ». */
  action: string;
  entityType: string;
  entityId?: string | null;
  before?: Prisma.InputJsonValue | null;
  after?: Prisma.InputJsonValue | null;
}

type PrismaTx = Prisma.TransactionClient | PrismaService;

/**
 * Journal d'audit. À appeler dans la même transaction que la modification auditée
 * (paramètre `tx`) pour qu'aucune modification ne soit enregistrée sans sa trace.
 * Ne jamais y inscrire de secret (mot de passe, jeton).
 */
@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Enregistre plusieurs entrées en une requête (opérations en masse : import, validation d'un lot). */
  async recordMany(entries: readonly AuditEntry[], tx: PrismaTx = this.prisma): Promise<void> {
    if (entries.length === 0) return;
    const metadata = RequestContext.metadata();
    await tx.auditLog.createMany({
      data: entries.map((entry) => ({
        organizationId: entry.organizationId ?? null,
        actorUserId: entry.actorUserId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        ...(entry.before !== undefined && entry.before !== null ? { before: entry.before } : {}),
        ...(entry.after !== undefined && entry.after !== null ? { after: entry.after } : {}),
        ip: metadata.ip,
        userAgent: metadata.userAgent,
        requestId: metadata.requestId,
      })),
    });
  }

  async record(entry: AuditEntry, tx: PrismaTx = this.prisma): Promise<void> {
    const metadata = RequestContext.metadata();
    await tx.auditLog.create({
      data: {
        organizationId: entry.organizationId ?? null,
        actorUserId: entry.actorUserId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        ...(entry.before !== undefined && entry.before !== null ? { before: entry.before } : {}),
        ...(entry.after !== undefined && entry.after !== null ? { after: entry.after } : {}),
        ip: metadata.ip,
        userAgent: metadata.userAgent,
        requestId: metadata.requestId,
      },
    });
  }
}

/** Ne conserve que les champs modifiés, pour des entrées d'audit lisibles. */
export function changedFields<T extends Record<string, unknown>>(
  before: T,
  after: T,
): { before: Partial<T>; after: Partial<T> } | null {
  const changedBefore: Partial<T> = {};
  const changedAfter: Partial<T> = {};
  for (const key of Object.keys(after) as (keyof T)[]) {
    if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
      changedBefore[key] = before[key];
      changedAfter[key] = after[key];
    }
  }
  return Object.keys(changedAfter).length === 0
    ? null
    : { before: changedBefore, after: changedAfter };
}
