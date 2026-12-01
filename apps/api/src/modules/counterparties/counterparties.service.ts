import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type CounterpartyDto,
  type counterpartyQuerySchema,
  type createCounterpartySchema,
  type CurrencyAmountsDto,
  type updateCounterpartySchema,
} from '@financepilot/contracts';
import { Money } from '@financepilot/money';
import { type Counterparty, type Prisma } from '@prisma/client';
import { type z } from 'zod';
import {
  type AuthenticatedUser,
  type CurrentMembershipContext,
} from '../../common/auth/decorators';
import { fromBusinessDate, todayIn } from '../../common/dates/business-date';
import { AppException } from '../../common/errors/app-exception';
import { isUniqueViolation } from '../../common/errors/prisma-errors';
import { compact } from '../../common/utils/compact';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService, changedFields } from '../audit/audit.service';

type CreateInput = z.output<typeof createCounterpartySchema>;
type UpdateInput = z.output<typeof updateCounterpartySchema>;
type Query = z.output<typeof counterpartyQuerySchema>;

const notFound = () =>
  new AppException('COUNTERPARTY_NOT_FOUND', 'Tiers introuvable', HttpStatus.NOT_FOUND);
const nameTaken = () =>
  new AppException(
    'COUNTERPARTY_NAME_TAKEN',
    'Un tiers de même nature porte déjà ce nom',
    HttpStatus.CONFLICT,
  );

interface Stats {
  amounts: CurrencyAmountsDto[];
  documentCount: number;
  overdueCount: number;
}
const NO_STATS: Stats = { amounts: [], documentCount: 0, overdueCount: 0 };

function toDto(counterparty: Counterparty, stats: Stats = NO_STATS): CounterpartyDto {
  return {
    id: counterparty.id,
    kind: counterparty.kind,
    name: counterparty.name,
    contactName: counterparty.contactName,
    email: counterparty.email,
    phone: counterparty.phone,
    address: counterparty.address,
    taxId: counterparty.taxId,
    paymentTermsDays: counterparty.paymentTermsDays,
    notes: counterparty.notes,
    archived: counterparty.archivedAt !== null,
    stats,
  };
}

function auditable(counterparty: Counterparty): Record<string, unknown> {
  const {
    id: _id,
    organizationId: _o,
    createdAt: _c,
    updatedAt: _u,
    archivedAt,
    ...fields
  } = counterparty;
  return { ...fields, archived: archivedAt !== null };
}

@Injectable()
export class CounterpartiesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(organizationId: string, query: Query): Promise<CounterpartyDto[]> {
    const counterparties = await this.prisma.counterparty.findMany({
      where: {
        organizationId,
        ...(query.kind ? { kind: query.kind } : {}),
        ...(query.includeArchived ? {} : { archivedAt: null }),
        ...(query.q
          ? {
              OR: [
                { name: { contains: query.q, mode: 'insensitive' } },
                { email: { contains: query.q, mode: 'insensitive' } },
                { taxId: { contains: query.q, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
      orderBy: { name: 'asc' },
    });
    const stats = await this.stats(
      organizationId,
      counterparties.map((c) => c.id),
    );
    return counterparties.map((c) => toDto(c, stats.get(c.id)));
  }

  async get(organizationId: string, counterpartyId: string): Promise<CounterpartyDto> {
    const counterparty = await this.prisma.counterparty.findFirst({
      where: { id: counterpartyId, organizationId },
    });
    if (!counterparty) throw notFound();
    return toDto(
      counterparty,
      (await this.stats(organizationId, [counterparty.id])).get(counterparty.id),
    );
  }

  async create(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    input: CreateInput,
  ): Promise<CounterpartyDto> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const created = await tx.counterparty.create({
          data: {
            organizationId: membership.organizationId,
            kind: input.kind,
            name: input.name,
            contactName: input.contactName ?? null,
            email: input.email ?? null,
            phone: input.phone ?? null,
            address: input.address ?? null,
            taxId: input.taxId ?? null,
            paymentTermsDays: input.paymentTermsDays ?? null,
            notes: input.notes ?? null,
          },
        });
        await this.audit.record(
          {
            organizationId: membership.organizationId,
            actorUserId: actor.userId,
            action: 'counterparty.created',
            entityType: 'counterparty',
            entityId: created.id,
            after: auditable(created) as Prisma.InputJsonValue,
          },
          tx,
        );
        return toDto(created);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw nameTaken();
      throw error;
    }
  }

  async update(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    counterpartyId: string,
    input: UpdateInput,
  ): Promise<CounterpartyDto> {
    const { archived, ...fields } = input;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const before = await tx.counterparty.findFirst({
          where: { id: counterpartyId, organizationId: membership.organizationId },
        });
        if (!before) throw notFound();
        const after = await tx.counterparty.update({
          where: { id: before.id },
          data: {
            ...compact(fields),
            ...(archived === undefined
              ? {}
              : { archivedAt: archived ? (before.archivedAt ?? new Date()) : null }),
          },
        });
        const diff = changedFields(auditable(before), auditable(after));
        if (diff) {
          await this.audit.record(
            {
              organizationId: membership.organizationId,
              actorUserId: actor.userId,
              action:
                archived === true
                  ? 'counterparty.archived'
                  : archived === false
                    ? 'counterparty.restored'
                    : 'counterparty.updated',
              entityType: 'counterparty',
              entityId: after.id,
              before: diff.before as Prisma.InputJsonValue,
              after: diff.after as Prisma.InputJsonValue,
            },
            tx,
          );
        }
        return toDto(
          after,
          (await this.stats(membership.organizationId, [after.id])).get(after.id),
        );
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw nameTaken();
      throw error;
    }
  }

  /**
   * Montants facturés (documents émis, hors annulés), payés et restant dus, par devise, et
   * nombre de documents en retard. Ne mélange jamais deux devises.
   */
  private async stats(organizationId: string, ids: readonly string[]): Promise<Map<string, Stats>> {
    if (ids.length === 0) return new Map();
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { timezone: true },
    });
    const today = fromBusinessDate(todayIn(organization.timezone));
    const where = {
      organizationId,
      counterpartyId: { in: [...ids] },
      lifecycle: 'ISSUED' as const,
    };
    const [sums, overdue] = await Promise.all([
      this.prisma.document.groupBy({
        by: ['counterpartyId', 'currency'],
        where,
        _sum: { total: true, paidAmount: true },
        _count: { _all: true },
        orderBy: [{ counterpartyId: 'asc' }, { currency: 'asc' }],
      }),
      this.prisma.document.findMany({
        where: { ...where, dueDate: { lt: today } },
        select: { counterpartyId: true, total: true, paidAmount: true },
      }),
    ]);

    const result = new Map<string, Stats>();
    for (const row of sums) {
      if (!row.counterpartyId) continue;
      const billed = Money.of(row._sum.total?.toFixed(4) ?? '0', row.currency);
      const paid = Money.of(row._sum.paidAmount?.toFixed(4) ?? '0', row.currency);
      const stats = result.get(row.counterpartyId) ?? {
        amounts: [],
        documentCount: 0,
        overdueCount: 0,
      };
      stats.amounts.push({
        currency: row.currency,
        billed: billed.toString(),
        paid: paid.toString(),
        remaining: billed.minus(paid).toString(),
      });
      stats.documentCount += typeof row._count === 'object' ? row._count._all : 0;
      result.set(row.counterpartyId, stats);
    }
    for (const document of overdue) {
      if (!document.counterpartyId || !document.total.greaterThan(document.paidAmount)) continue;
      const stats = result.get(document.counterpartyId);
      if (stats) stats.overdueCount += 1;
    }
    return result;
  }
}
