import { Injectable } from '@nestjs/common';
import {
  AGING_BUCKETS,
  type AgedBalanceDto,
  type AgingBucket,
  type BucketTotalDto,
  type OutstandingCounterpartyDto,
  type OutstandingDocumentDto,
  SCHEDULE_BUCKETS,
  type ScheduleBucket,
} from '@financepilot/contracts';
import { Money, sum } from '@financepilot/money';
import { toBusinessDate, todayIn } from '../../common/dates/business-date';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { loadRateBook } from '../dashboard/domain/sources';
import { agingBucket, daysPastDue, scheduleBucket } from './domain/aging';

/**
 * Créances (factures émises) et dettes fournisseurs non soldées, à ce jour : balance âgée,
 * échéancier et détail par tiers. Restant dû = TTC − paiements validés.
 */
@Injectable()
export class ReceivablesService {
  constructor(private readonly prisma: PrismaService) {}

  async agedBalance(organizationId: string, kind: 'INVOICE' | 'BILL'): Promise<AgedBalanceDto> {
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { baseCurrency: true, timezone: true },
    });
    const base = organization.baseCurrency;
    const today = todayIn(organization.timezone);
    const [book, documents] = await Promise.all([
      loadRateBook(this.prisma, organizationId, base),
      this.prisma.document.findMany({
        where: {
          organizationId,
          kind,
          lifecycle: 'ISSUED',
          paidAmount: { lt: this.prisma.document.fields.total },
        },
        include: { counterparty: { select: { id: true, name: true } } },
        orderBy: [{ dueDate: 'asc' }, { issueDate: 'asc' }, { id: 'asc' }],
      }),
    ]);

    const open = documents.map((d) => {
      const remaining = Money.of(d.total.toFixed(4), d.currency).minus(
        Money.of(d.paidAmount.toFixed(4), d.currency),
      );
      const days = daysPastDue(toBusinessDate(d.dueDate), today);
      return {
        document: d,
        remaining,
        converted: book.convert(remaining.toStorageString(), d.currency, today),
        days,
        aging: agingBucket(days),
        schedule: scheduleBucket(days),
      };
    });
    type Open = (typeof open)[number];

    const converted = (items: readonly Open[]) =>
      sum(
        items.flatMap((i) => (i.converted ? [i.converted] : [])),
        base,
      )
        .round()
        .toString();
    const byCurrency = (items: readonly Open[]) =>
      [...new Set(items.map((i) => i.document.currency))].sort().map((currency) => ({
        currency,
        amount: sum(
          items.filter((i) => i.document.currency === currency).map((i) => i.remaining),
          currency,
        ).toString(),
      }));
    const totals = <K extends string>(
      keys: readonly K[],
      keyOf: (i: Open) => K,
    ): BucketTotalDto<K>[] =>
      keys.map((key) => {
        const items = open.filter((i) => keyOf(i) === key);
        return {
          key,
          amounts: byCurrency(items),
          converted: converted(items),
          count: items.length,
        };
      });

    const groups = new Map<string | null, Open[]>();
    for (const item of open) {
      const key = item.document.counterpartyId;
      groups.set(key, [...(groups.get(key) ?? []), item]);
    }
    const byCounterparty: OutstandingCounterpartyDto[] = [...groups.values()]
      .map((items) => ({
        counterparty: items[0]?.document.counterparty ?? null,
        buckets: Object.fromEntries(
          AGING_BUCKETS.map((b) => [b, converted(items.filter((i) => i.aging === b))]),
        ) as Record<AgingBucket, string>,
        total: converted(items),
        amounts: byCurrency(items).map((row) => ({
          currency: row.currency,
          billed: sum(
            items
              .filter((i) => i.document.currency === row.currency)
              .map((i) => Money.of(i.document.total.toFixed(4), row.currency)),
            row.currency,
          ).toString(),
          paid: sum(
            items
              .filter((i) => i.document.currency === row.currency)
              .map((i) => Money.of(i.document.paidAmount.toFixed(4), row.currency)),
            row.currency,
          ).toString(),
          remaining: row.amount,
        })),
        count: items.length,
      }))
      .sort((a, b) => Money.of(b.total, base).compare(Money.of(a.total, base)));

    const docs: OutstandingDocumentDto[] = open.map((i) => ({
      id: i.document.id,
      reference: i.document.reference,
      counterparty: i.document.counterparty,
      issueDate: toBusinessDate(i.document.issueDate),
      dueDate: toBusinessDate(i.document.dueDate),
      currency: i.document.currency,
      total: Money.of(i.document.total.toFixed(4), i.document.currency).toString(),
      remaining: i.remaining.toString(),
      daysPastDue: i.days,
      aging: i.aging,
      schedule: i.schedule,
    }));

    return {
      kind,
      asOf: today,
      baseCurrency: base,
      total: converted(open),
      aging: totals<AgingBucket>(AGING_BUCKETS, (i) => i.aging),
      schedule: totals<ScheduleBucket>(SCHEDULE_BUCKETS, (i) => i.schedule),
      byCounterparty,
      documents: docs,
      unconvertedCurrencies: book.unconvertedCurrencies,
    };
  }
}
