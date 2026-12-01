import { Injectable } from '@nestjs/common';
import {
  type DashboardBreakdownRowDto,
  type DashboardDto,
  type dashboardQuerySchema,
  type OutstandingDto,
} from '@financepilot/contracts';
import { Money, sum } from '@financepilot/money';
import { type z } from 'zod';
import { toBusinessDate, todayIn } from '../../common/dates/business-date';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { computeKpis, EXPENSE_CLASSES, type ExpenseClass, type PeriodFigures } from './domain/kpis';
import { buckets, resolvePeriod } from './domain/periods';
import { RateBook } from './domain/rate-book';

type Query = z.output<typeof dashboardQuerySchema>;

interface EngagementRow {
  flow: 'INCOME' | 'EXPENSE';
  date: Date;
  currency: string;
  pnlClass: string | null;
  categoryId: string | null;
  counterpartyId: string | null;
  amount: string;
}
interface FlowRow {
  date: Date;
  currency: string;
  direction: 'IN' | 'OUT';
  amount: string;
}
interface AccountRow {
  id: string;
  currency: string;
  openingBalance: string;
  openingDate: Date;
}
interface ActivityRow {
  accountId: string;
  date: Date;
  net: string;
}
interface OutstandingRow {
  kind: 'INVOICE' | 'BILL';
  currency: string;
  overdue: boolean;
  amount: string;
  count: number;
}

/** Ligne de résultat convertie en devise de base, prête à être ventilée. */
interface ConvertedLine {
  flow: 'INCOME' | 'EXPENSE';
  date: string;
  pnlClass: string | null;
  categoryId: string | null;
  counterpartyId: string | null;
  amount: Money;
}

const TOP_CATEGORIES = 6;
const TOP_CUSTOMERS = 5;

/** Un produit entre-t-il dans le chiffre d'affaires ? (REVENUE ou non catégorisé) */
const isRevenue = (line: { pnlClass: string | null }) =>
  line.pnlClass === null || line.pnlClass === 'REVENUE';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async get(organizationId: string, query: Query): Promise<DashboardDto> {
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { baseCurrency: true, timezone: true, fiscalYearStartMonth: true },
    });
    const base = organization.baseCurrency;
    const today = todayIn(organization.timezone);
    const period = resolvePeriod({
      period: query.period,
      today,
      fiscalYearStartMonth: organization.fiscalYearStartMonth,
      from: query.from,
      to: query.to,
      compare: query.compare === 'previous',
    });
    const rangeFrom = period.previous?.from ?? period.from;
    const rangeTo = period.to;

    const [rates, engagement, flows, accounts, activity, outstanding] = await Promise.all([
      this.prisma.exchangeRate.findMany({
        where: { organizationId, baseCurrency: base },
        select: { currency: true, rateDate: true, rate: true },
      }),
      this.engagement(organizationId, rangeFrom, rangeTo),
      this.flows(organizationId, rangeFrom, rangeTo),
      this.accounts(organizationId),
      this.activity(organizationId, rangeTo < today ? rangeTo : today),
      this.outstanding(organizationId, today),
    ]);
    const book = new RateBook(
      base,
      rates.map((r) => ({
        currency: r.currency,
        rateDate: toBusinessDate(r.rateDate),
        rate: r.rate.toFixed(8),
      })),
    );

    // Résultat (engagement) : conversion de chaque ligne au taux de sa date.
    const lines: (ConvertedLine & { missing: boolean })[] = engagement.map((row) => {
      const date = toBusinessDate(row.date);
      const converted = book.convert(row.amount, row.currency, date);
      return {
        flow: row.flow,
        date,
        pnlClass: row.pnlClass,
        categoryId: row.categoryId,
        counterpartyId: row.counterpartyId,
        amount: converted ?? Money.zero(base),
        missing: converted === null,
      };
    });
    const cashLines = flows.map((row) => {
      const date = toBusinessDate(row.date);
      const converted = book.convert(row.amount, row.currency, date);
      return {
        date,
        direction: row.direction,
        amount: converted ?? Money.zero(base),
        missing: converted === null,
      };
    });

    // Trésorerie à une date : comptes actifs, solde initial + mouvements validés jusqu'à la date.
    const cashAt = (date: string): { value: Money | null; missing: boolean } => {
      const open = accounts.filter((a) => toBusinessDate(a.openingDate) <= date);
      // Aucun compte ouvert à cette date : valeur non calculable, pas zéro.
      if (open.length === 0) return { value: null, missing: false };
      let missing = false;
      const amounts = open.flatMap((account) => {
        const balance = activity
          .filter((row) => row.accountId === account.id && toBusinessDate(row.date) <= date)
          .reduce(
            (acc, row) => acc.plus(Money.of(row.net, account.currency)),
            Money.of(account.openingBalance, account.currency),
          );
        const converted = book.convert(balance.toStorageString(), account.currency, date);
        if (!converted) missing = true;
        return converted ? [converted] : [];
      });
      return { value: sum(amounts, base), missing };
    };

    const figures = (from: string, to: string): PeriodFigures => {
      const inRange = lines.filter((l) => l.date >= from && l.date <= to);
      const cashInRange = cashLines.filter((l) => l.date >= from && l.date <= to);
      const total = (items: readonly { amount: Money }[]) =>
        sum(
          items.map((i) => i.amount),
          base,
        );
      const income = inRange.filter((l) => l.flow === 'INCOME');
      const expenses = inRange.filter((l) => l.flow === 'EXPENSE');
      const byClass = Object.fromEntries(
        EXPENSE_CLASSES.map((c) => [
          c,
          total(expenses.filter((l) => (l.pnlClass ?? 'NONE') === c)),
        ]),
      ) as Record<ExpenseClass, Money>;
      const asOf = to < today ? to : today;
      const cash = cashAt(asOf);
      return {
        revenue: total(income.filter(isRevenue)),
        otherIncome: total(income.filter((l) => !isRevenue(l))),
        expenses: byClass,
        cashEnd: cash.value,
        cashIn: total(cashInRange.filter((l) => l.direction === 'IN')),
        cashOut: total(cashInRange.filter((l) => l.direction === 'OUT')),
        incomplete: {
          result: inRange.some((l) => l.missing),
          flows: cashInRange.some((l) => l.missing),
          cashEnd: cash.missing,
        },
      };
    };

    const current = figures(period.from, period.to);
    const previous = period.previous ? figures(period.previous.from, period.previous.to) : null;

    // Situation à aujourd'hui : créances et dettes (TTC), converties au taux du jour.
    const snapshotState = { missing: false };
    const outstandingOf = (kind: 'INVOICE' | 'BILL'): OutstandingDto & { money: Money } => {
      const rows = outstanding.filter((r) => r.kind === kind);
      const convert = (row: OutstandingRow) => {
        const value = book.convert(row.amount, row.currency, today);
        if (!value) snapshotState.missing = true;
        return value ?? Money.zero(base);
      };
      const all = sum(rows.map(convert), base);
      const overdue = sum(rows.filter((r) => r.overdue).map(convert), base);
      return {
        money: all,
        total: all.round().toString(),
        overdue: overdue.round().toString(),
        overdueCount: rows.filter((r) => r.overdue).reduce((n, r) => n + r.count, 0),
      };
    };
    const receivables = outstandingOf('INVOICE');
    const payables = outstandingOf('BILL');
    const todayCash = cashAt(today);

    const kpis = computeKpis({
      current,
      previous,
      cashAsOf: period.to < today ? period.to : today,
      previousCashAsOf: period.previous?.to ?? null,
      snapshot: {
        asOf: today,
        receivables: receivables.money,
        payables: payables.money,
        cash: todayCash.value,
        incomplete: snapshotState.missing || todayCash.missing,
      },
    });

    const currentLines = lines.filter((l) => l.date >= period.from && l.date <= period.to);
    const series = buckets(period.from, period.to, period.granularity).map((bucket) => {
      const inBucket = currentLines.filter((l) => l.date >= bucket.start && l.date <= bucket.end);
      const amount = (items: readonly ConvertedLine[]) =>
        sum(
          items.map((i) => i.amount),
          base,
        )
          .round()
          .toString();
      return {
        start: bucket.start,
        end: bucket.end,
        revenue: amount(inBucket.filter((l) => l.flow === 'INCOME' && isRevenue(l))),
        expenses: amount(inBucket.filter((l) => l.flow === 'EXPENSE')),
        cash: bucket.end <= today ? (cashAt(bucket.end).value?.round().toString() ?? null) : null,
      };
    });

    const [expensesByCategory, revenueByCustomer] = await Promise.all([
      this.breakdown(
        currentLines.filter((l) => l.flow === 'EXPENSE'),
        (l) => l.categoryId,
        TOP_CATEGORIES,
        base,
        (ids) =>
          this.prisma.category.findMany({
            where: { organizationId, id: { in: ids } },
            select: { id: true, name: true, color: true },
          }),
      ),
      this.breakdown(
        currentLines.filter((l) => l.flow === 'INCOME' && isRevenue(l)),
        (l) => l.counterpartyId,
        TOP_CUSTOMERS,
        base,
        async (ids) =>
          (
            await this.prisma.counterparty.findMany({
              where: { organizationId, id: { in: ids } },
              select: { id: true, name: true },
            })
          ).map((c) => ({ ...c, color: null })),
      ),
    ]);

    return {
      baseCurrency: base,
      period: { key: query.period, from: period.from, to: period.to },
      previous: period.previous,
      granularity: period.granularity,
      today,
      kpis,
      series,
      expensesByCategory,
      revenueByCustomer,
      receivables: {
        total: receivables.total,
        overdue: receivables.overdue,
        overdueCount: receivables.overdueCount,
      },
      payables: {
        total: payables.total,
        overdue: payables.overdue,
        overdueCount: payables.overdueCount,
      },
      unconvertedCurrencies: book.unconvertedCurrencies,
      hasCostOfSales: !current.expenses.COST_OF_SALES.isZero(),
    };
  }

  /** Ventilation décroissante : les `top` premiers, « non renseigné », puis « autres ». */
  private async breakdown(
    items: readonly ConvertedLine[],
    keyOf: (line: ConvertedLine) => string | null,
    top: number,
    base: string,
    names: (ids: string[]) => Promise<{ id: string; name: string; color: string | null }[]>,
  ): Promise<DashboardBreakdownRowDto[]> {
    const totals = new Map<string | null, Money>();
    for (const item of items) {
      const key = keyOf(item);
      totals.set(key, (totals.get(key) ?? Money.zero(base)).plus(item.amount));
    }
    const named = [...totals.entries()]
      .filter((entry): entry is [string, Money] => entry[0] !== null && !entry[1].isZero())
      .sort((a, b) => b[1].compare(a[1]));
    const shown = named.slice(0, top);
    const rest = named.slice(top);
    const lookup = new Map((await names(shown.map(([id]) => id))).map((n) => [n.id, n]));
    const rows: DashboardBreakdownRowDto[] = shown.map(([id, amount]) => ({
      id,
      type: 'item',
      name: lookup.get(id)?.name ?? null,
      color: lookup.get(id)?.color ?? null,
      amount: amount.round().toString(),
    }));
    const unassigned = totals.get(null);
    if (unassigned && !unassigned.isZero()) {
      rows.push({
        id: null,
        type: 'none',
        name: null,
        color: null,
        amount: unassigned.round().toString(),
      });
    }
    if (rest.length > 0) {
      rows.push({
        id: null,
        type: 'other',
        name: null,
        color: null,
        amount: sum(
          rest.map(([, amount]) => amount),
          base,
        )
          .round()
          .toString(),
      });
    }
    return rows;
  }

  /**
   * Base engagement (arbitrages A1, A2, A3) : factures émises et fournisseurs en HT à leur date
   * d'émission, plus les transactions validées de revenu ou de dépense qui ne règlent aucune
   * facture (une transaction de paiement n'est jamais recomptée).
   */
  private engagement(organizationId: string, from: string, to: string): Promise<EngagementRow[]> {
    return this.prisma.$queryRaw<EngagementRow[]>`
      SELECT CASE WHEN d.kind = 'INVOICE' THEN 'INCOME' ELSE 'EXPENSE' END AS flow,
        d.issue_date AS date, d.currency, c.pnl_class::text AS "pnlClass",
        d.category_id AS "categoryId", d.counterparty_id AS "counterpartyId",
        SUM(d.subtotal)::text AS amount
      FROM documents d
      LEFT JOIN categories c ON c.organization_id = d.organization_id AND c.id = d.category_id
      WHERE d.organization_id = ${organizationId}::uuid AND d.lifecycle = 'ISSUED'
        AND d.issue_date BETWEEN ${from}::date AND ${to}::date
      GROUP BY 1, 2, 3, 4, 5, 6
      UNION ALL
      SELECT t.type::text AS flow, t.date, t.currency, c.pnl_class::text,
        t.category_id, t.counterparty_id, SUM(t.amount)::text
      FROM transactions t
      LEFT JOIN categories c ON c.organization_id = t.organization_id AND c.id = t.category_id
      WHERE t.organization_id = ${organizationId}::uuid AND t.status = 'VALIDATED'
        AND t.type IN ('INCOME', 'EXPENSE')
        AND t.date BETWEEN ${from}::date AND ${to}::date
        AND NOT EXISTS (
          SELECT 1 FROM payments p
          WHERE p.organization_id = t.organization_id AND p.transaction_id = t.id
        )
      GROUP BY 1, 2, 3, 4, 5, 6`;
  }

  /** Base trésorerie : transactions validées (TTC), hors transferts entre comptes. */
  private flows(organizationId: string, from: string, to: string): Promise<FlowRow[]> {
    return this.prisma.$queryRaw<FlowRow[]>`
      SELECT t.date, t.currency, t.direction::text AS direction, SUM(t.amount)::text AS amount
      FROM transactions t
      WHERE t.organization_id = ${organizationId}::uuid AND t.status = 'VALIDATED'
        AND t.type <> 'TRANSFER' AND t.date BETWEEN ${from}::date AND ${to}::date
      GROUP BY 1, 2, 3`;
  }

  private async accounts(organizationId: string): Promise<AccountRow[]> {
    const accounts = await this.prisma.financialAccount.findMany({
      where: { organizationId, isActive: true },
      select: { id: true, currency: true, openingBalance: true, openingBalanceDate: true },
    });
    return accounts.map((a) => ({
      id: a.id,
      currency: a.currency,
      openingBalance: a.openingBalance.toFixed(4),
      openingDate: a.openingBalanceDate,
    }));
  }

  /** Mouvements validés nets par compte et par jour, depuis le solde initial (transferts compris). */
  private activity(organizationId: string, until: string): Promise<ActivityRow[]> {
    return this.prisma.$queryRaw<ActivityRow[]>`
      SELECT t.account_id AS "accountId", t.date,
        SUM(CASE WHEN t.direction = 'IN' THEN t.amount ELSE -t.amount END)::text AS net
      FROM transactions t
      JOIN financial_accounts a ON a.organization_id = t.organization_id AND a.id = t.account_id
      WHERE t.organization_id = ${organizationId}::uuid AND t.status = 'VALIDATED'
        AND a.is_active AND t.date >= a.opening_balance_date AND t.date <= ${until}::date
      GROUP BY 1, 2
      ORDER BY 2`;
  }

  /** Restant dû des documents émis, TTC, réparti entre échu et non échu. */
  private outstanding(organizationId: string, today: string): Promise<OutstandingRow[]> {
    return this.prisma.$queryRaw<OutstandingRow[]>`
      SELECT d.kind::text AS kind, d.currency, (d.due_date < ${today}::date) AS overdue,
        SUM(d.total - d.paid_amount)::text AS amount, COUNT(*)::int AS count
      FROM documents d
      WHERE d.organization_id = ${organizationId}::uuid AND d.lifecycle = 'ISSUED'
        AND d.paid_amount < d.total
      GROUP BY 1, 2, 3`;
  }
}
