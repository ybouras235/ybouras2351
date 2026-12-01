import { HttpStatus, Injectable } from '@nestjs/common';
import {
  FORECAST_SCENARIOS,
  type ForecastDto,
  type ForecastKnownItemDto,
  type forecastQuerySchema,
  type ForecastScenario,
  MAX_FORECAST_DAYS,
} from '@financepilot/contracts';
import { Money, sum } from '@financepilot/money';
import { type z } from 'zod';
import { AppException } from '../../common/errors/app-exception';
import { toBusinessDate, todayIn } from '../../common/dates/business-date';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { DashboardService } from '../dashboard/dashboard.service';
import { loadRateBook } from '../dashboard/domain/sources';
import { ReceivablesService } from '../receivables/receivables.service';
import {
  addDays,
  daysBetween,
  forecastPoints,
  type KnownFlow,
  projectScenario,
  type ScenarioResult,
} from './domain/forecast';

type Query = z.output<typeof forecastQuerySchema>;

/** Jours d'historique servant de base aux estimations (flux non rattachés à une facture). */
export const ESTIMATE_BASIS_DAYS = 90;
const HISTORY_DAYS = 30;

/**
 * Prévision de trésorerie (CDC §4.15) : distingue le réel (soldes), les échéances connues
 * (factures émises et fournisseurs non soldées, transactions validées datées dans le futur)
 * et les estimations (flux moyens observés), en trois scénarios.
 */
@Injectable()
export class ForecastService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dashboard: DashboardService,
    private readonly receivables: ReceivablesService,
  ) {}

  async forecast(organizationId: string, query: Query): Promise<ForecastDto> {
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { baseCurrency: true, timezone: true, lowCashThreshold: true },
    });
    const base = organization.baseCurrency;
    const today = todayIn(organization.timezone);
    const to =
      query.horizon === 'custom' ? (query.to ?? today) : addDays(today, Number(query.horizon));
    const days = daysBetween(today, to);
    if (days < 1 || days > MAX_FORECAST_DAYS) {
      throw new AppException(
        'VALIDATION_FAILED',
        'La fin de la prévision doit être dans les 365 prochains jours',
        HttpStatus.BAD_REQUEST,
      );
    }
    const basisFrom = addDays(today, -ESTIMATE_BASIS_DAYS);
    const basisTo = addDays(today, -1);

    const [history, receivables, payables, book, scheduled, basis] = await Promise.all([
      this.dashboard.get(organizationId, {
        period: 'custom',
        from: addDays(today, -HISTORY_DAYS),
        to: today,
        compare: 'none',
      }),
      this.receivables.agedBalance(organizationId, 'INVOICE'),
      this.receivables.agedBalance(organizationId, 'BILL'),
      loadRateBook(this.prisma, organizationId, base),
      // Transactions validées datées dans le futur (hors transferts) : des mouvements connus.
      this.prisma.transaction.findMany({
        where: {
          organizationId,
          status: 'VALIDATED',
          type: { not: 'TRANSFER' },
          date: { gt: new Date(`${today}T00:00:00Z`), lte: new Date(`${to}T00:00:00Z`) },
          account: { isActive: true },
        },
        select: {
          date: true,
          amount: true,
          currency: true,
          direction: true,
          description: true,
          counterparty: { select: { name: true } },
        },
      }),
      // Base des estimations : revenus et dépenses validés non rattachés à une facture.
      this.prisma.$queryRaw<
        { date: Date; currency: string; direction: 'IN' | 'OUT'; amount: string }[]
      >`
        SELECT t.date, t.currency, t.direction::text AS direction, SUM(t.amount)::text AS amount
        FROM transactions t
        WHERE t.organization_id = ${organizationId}::uuid AND t.status = 'VALIDATED'
          AND t.type IN ('INCOME', 'EXPENSE')
          AND t.date BETWEEN ${basisFrom}::date AND ${basisTo}::date
          AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.organization_id = t.organization_id AND p.transaction_id = t.id)
        GROUP BY 1, 2, 3`,
    ]);

    const zero = Money.zero(base);
    const knownItems: ForecastKnownItemDto[] = [];
    const known: KnownFlow[] = [];
    for (const [list, kind] of [
      [receivables.documents, 'receivable'],
      [payables.documents, 'payable'],
    ] as const) {
      for (const doc of list) {
        const converted = book.convert(
          Money.of(doc.remaining, doc.currency).toStorageString(),
          doc.currency,
          today,
        );
        if (!converted) continue;
        const signed = kind === 'payable' ? converted.negate() : converted;
        known.push({ kind, dueDate: doc.dueDate, amount: signed });
        knownItems.push({
          date: doc.dueDate < today ? today : doc.dueDate,
          dueDate: doc.dueDate,
          kind,
          label: doc.reference ?? '',
          counterparty: doc.counterparty?.name ?? null,
          currency: doc.currency,
          amount: doc.remaining,
          converted: signed.round().toString(),
          overdue: doc.daysPastDue > 0,
        });
      }
    }
    for (const tx of scheduled) {
      const date = toBusinessDate(tx.date);
      const converted = book.convert(tx.amount.toFixed(4), tx.currency, today);
      if (!converted) continue;
      const signed = tx.direction === 'OUT' ? converted.negate() : converted;
      known.push({ kind: 'scheduled', dueDate: date, amount: signed });
      knownItems.push({
        date,
        dueDate: date,
        kind: 'scheduled',
        label: tx.description,
        counterparty: tx.counterparty?.name ?? null,
        currency: tx.currency,
        amount: Money.of(tx.amount.toFixed(4), tx.currency).toString(),
        converted: signed.round().toString(),
        overdue: false,
      });
    }

    const basisTotal = (direction: 'IN' | 'OUT') =>
      sum(
        basis
          .filter((row) => row.direction === direction)
          .flatMap((row) => {
            const value = book.convert(row.amount, row.currency, toBusinessDate(row.date));
            return value ? [value] : [];
          }),
        base,
      );
    const basisIn = basisTotal('IN');
    const basisOut = basisTotal('OUT');

    const todayPoint = history.series.find((b) => b.end === today);
    const startBalance = todayPoint?.cash ?? null;
    const threshold = organization.lowCashThreshold
      ? Money.of(organization.lowCashThreshold.toFixed(4), base)
      : null;
    const input = {
      today,
      to,
      currency: base,
      startBalance: startBalance === null ? zero : Money.of(startBalance, base),
      threshold,
      known,
      basisIn,
      basisOut,
      basisDays: ESTIMATE_BASIS_DAYS,
    };
    const results = Object.fromEntries(
      FORECAST_SCENARIOS.map((s) => [s, projectScenario(input, s)]),
    ) as Record<ForecastScenario, ScenarioResult>;

    const daily = (total: Money) =>
      Money.of(total.amount.div(ESTIMATE_BASIS_DAYS).toDecimalPlaces(2), base).toString();
    return {
      baseCurrency: base,
      today,
      to,
      startBalance,
      threshold: threshold?.round().toString() ?? null,
      estimateBasis: {
        from: basisFrom,
        to: basisTo,
        dailyIn: daily(basisIn),
        dailyOut: daily(basisOut),
      },
      scenarios: FORECAST_SCENARIOS.map((s) => results[s].dto),
      points: forecastPoints(
        history.series.map((b) => ({
          date: b.end,
          balance: b.cash === null ? null : Money.of(b.cash, base),
        })),
        today,
        results,
      ),
      knownItems: knownItems
        .filter((i) => i.date <= to)
        .sort((a, b) => a.date.localeCompare(b.date) || a.dueDate.localeCompare(b.dueDate)),
      unconvertedCurrencies: [
        ...new Set([...book.unconvertedCurrencies, ...history.unconvertedCurrencies]),
      ].sort(),
    };
  }
}
