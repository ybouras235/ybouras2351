import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type AgedBalanceDto,
  type DashboardDto,
  type KpiDto,
  type ReportCell,
  type reportQuerySchema,
  type ReportDto,
  type ReportSectionDto,
  type ReportType,
} from '@financepilot/contracts';
import { Decimal, Money, RoundingMode, sum } from '@financepilot/money';
import { type z } from 'zod';
import { AppException } from '../../common/errors/app-exception';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { BudgetsService } from '../budgets/budgets.service';
import { DashboardService } from '../dashboard/dashboard.service';
import { ReceivablesService } from '../receivables/receivables.service';
import { REPORT_LABELS } from './domain/report-labels';

type Query = z.output<typeof reportQuerySchema>;
type Locale = Query['locale'];

const text = (value: string | null | undefined): ReportCell => ({
  kind: 'text',
  value: value ?? null,
});
const amount = (value: string | null | undefined): ReportCell => ({
  kind: 'amount',
  value: value ?? null,
});
const ratio = (value: string | null | undefined): ReportCell => ({
  kind: 'ratio',
  value: value ?? null,
});
const date = (value: string | null | undefined): ReportCell => ({
  kind: 'date',
  value: value ?? null,
});
const integer = (value: number | null | undefined): ReportCell => ({
  kind: 'integer',
  value: value ?? null,
});

export function formatDate(value: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-MA' : locale, {
    dateStyle: 'medium',
    timeZone: 'UTC',
  }).format(new Date(`${value}T12:00:00Z`));
}

/**
 * Rapports financiers (CDC §4.16) : chaque rapport réutilise les calculs déjà testés (tableau de
 * bord, balance âgée, budgets) et les présente en sections tabulaires, rendues ensuite en JSON,
 * CSV, XLSX ou PDF. Période, devise et date de génération figurent toujours en en-tête.
 */
@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly dashboard: DashboardService,
    private readonly receivables: ReceivablesService,
    private readonly budgets: BudgetsService,
  ) {}

  async build(organizationId: string, type: ReportType, query: Query): Promise<ReportDto> {
    const l = REPORT_LABELS[query.locale];
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { legalName: true, tradeName: true, baseCurrency: true, timezone: true },
    });
    const generatedAt = new Intl.DateTimeFormat(query.locale === 'ar' ? 'ar-MA' : query.locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
      timeZone: organization.timezone,
    }).format(new Date());
    const header = {
      type,
      title: l.titles[type],
      organization: organization.tradeName ?? organization.legalName,
      currency: organization.baseCurrency,
      generatedAt,
    };
    const range = (from: string, to: string) =>
      l.range(formatDate(from, query.locale), formatDate(to, query.locale));

    if (type === 'receivables' || type === 'payables') {
      const data = await this.receivables.agedBalance(
        organizationId,
        type === 'receivables' ? 'INVOICE' : 'BILL',
      );
      return {
        ...header,
        periodLabel: l.asOf(formatDate(data.asOf, query.locale)),
        ...this.aged(data, type, query.locale),
      };
    }

    if (type === 'budgetVsActual') {
      const budgetId =
        query.budgetId ??
        (
          await this.prisma.budget.findFirst({
            where: { organizationId, status: 'ACTIVE' },
            orderBy: { startDate: 'desc' },
            select: { id: true },
          })
        )?.id;
      if (!budgetId) {
        throw new AppException(
          'REPORT_NO_BUDGET',
          'Aucun budget actif : choisissez un budget',
          HttpStatus.NOT_FOUND,
        );
      }
      const budget = await this.budgets.get(organizationId, budgetId);
      const sections: ReportSectionDto[] = (['INCOME', 'EXPENSE'] as const).flatMap((kind) => {
        const lines = budget.lines.filter((line) => line.category.kind === kind);
        if (lines.length === 0) return [];
        const total = budget.totalsAll[kind];
        return [
          {
            title: l.kinds[kind],
            columns: [
              l.columns.category ?? '',
              l.columns.budget ?? '',
              l.columns.actual ?? '',
              l.columns.variance ?? '',
              l.columns.ratio ?? '',
            ],
            rows: lines.map((line) => [
              text(line.category.name),
              amount(line.total.budget),
              amount(line.total.actual),
              amount(line.total.variance),
              ratio(line.total.ratio),
            ]),
            total: [
              text(l.total),
              amount(total.budget),
              amount(total.actual),
              amount(total.variance),
              ratio(total.ratio),
            ],
          },
        ];
      });
      return {
        ...header,
        title: `${l.titles.budgetVsActual} — ${budget.name}`,
        periodLabel: range(budget.startDate, budget.endDate),
        sections,
        notes: [
          l.notes.budget ?? '',
          ...this.unconverted(budget.unconvertedCurrencies, query.locale),
        ],
      };
    }

    const data = await this.dashboard.get(
      organizationId,
      {
        period: query.period,
        from: query.from,
        to: query.to,
        compare: type === 'summary' ? 'previous' : 'none',
      },
      { breakdownLimit: Number.MAX_SAFE_INTEGER },
    );
    const periodLabel = range(data.period.from, data.period.to);
    const bucketLabel = (b: { start: string; end: string }) => range(b.start, b.end);
    const notes = this.unconverted(data.unconvertedCurrencies, query.locale);

    switch (type) {
      case 'summary':
        return {
          ...header,
          periodLabel,
          sections: [
            {
              title: l.sections.indicators ?? '',
              columns: [
                l.columns.indicator ?? '',
                l.columns.value ?? '',
                l.columns.previous ?? '',
                l.columns.change ?? '',
              ],
              rows: data.kpis.map((kpi) => this.kpiRow(kpi, query.locale)),
              total: null,
            },
          ],
          notes: [
            data.previous
              ? `${l.columns.previous ?? ''} : ${range(data.previous.from, data.previous.to)}`
              : '',
            l.notes.engagement ?? '',
            l.notes.cash ?? '',
            ...notes,
          ].filter(Boolean),
        };
      case 'revenueByPeriod':
      case 'expensesByPeriod': {
        const key = type === 'revenueByPeriod' ? 'revenue' : 'expenses';
        return {
          ...header,
          periodLabel,
          sections: [
            {
              title: l.sections.byPeriod ?? '',
              columns: [l.columns.period ?? '', l.columns[key] ?? ''],
              rows: data.series.map((b) => [text(bucketLabel(b)), amount(b[key])]),
              total: [
                text(l.total),
                amount(
                  this.total(
                    data.series.map((b) => b[key]),
                    data.baseCurrency,
                  ),
                ),
              ],
            },
          ],
          notes: [l.notes.engagement ?? '', ...notes],
        };
      }
      case 'expensesByCategory': {
        const total = this.total(
          data.expensesByCategory.map((r) => r.amount),
          data.baseCurrency,
        );
        return {
          ...header,
          periodLabel,
          sections: [
            {
              title: l.titles.expensesByCategory,
              columns: [l.columns.category ?? '', l.columns.amount ?? '', l.columns.share ?? ''],
              rows: data.expensesByCategory.map((r) => [
                text(r.type === 'none' ? l.uncategorized : r.type === 'other' ? l.others : r.name),
                amount(r.amount),
                ratio(this.share(r.amount, total)),
              ]),
              total: [text(l.total), amount(total), ratio(total === '0.00' ? null : '1.0000')],
            },
          ],
          notes: [l.notes.engagement ?? '', ...notes],
        };
      }
      case 'profitAndLoss':
        return {
          ...header,
          periodLabel,
          sections: [this.pnl(data, query.locale)],
          notes: [l.notes.engagement ?? '', ...notes],
        };
      case 'cashFlow': {
        const net = (b: { cashIn: string; cashOut: string }) =>
          Money.of(b.cashIn, data.baseCurrency)
            .minus(Money.of(b.cashOut, data.baseCurrency))
            .toString();
        const totalIn = this.total(
          data.series.map((b) => b.cashIn),
          data.baseCurrency,
        );
        const totalOut = this.total(
          data.series.map((b) => b.cashOut),
          data.baseCurrency,
        );
        return {
          ...header,
          periodLabel,
          sections: [
            {
              title: l.sections.byPeriod ?? '',
              columns: [
                l.columns.period ?? '',
                l.columns.cashIn ?? '',
                l.columns.cashOut ?? '',
                l.columns.net ?? '',
                l.columns.endBalance ?? '',
              ],
              rows: data.series.map((b) => [
                text(bucketLabel(b)),
                amount(b.cashIn),
                amount(b.cashOut),
                amount(net(b)),
                amount(b.cash),
              ]),
              total: [
                text(l.total),
                amount(totalIn),
                amount(totalOut),
                amount(net({ cashIn: totalIn, cashOut: totalOut })),
                amount(data.series.at(-1)?.cash ?? null),
              ],
            },
          ],
          notes: [l.notes.cash ?? '', ...notes],
        };
      }
    }
  }

  private kpiRow(kpi: KpiDto, locale: Locale): ReportCell[] {
    const l = REPORT_LABELS[locale];
    const value = (v: string | null) => (kpi.unit === 'ratio' ? ratio(v) : amount(v));
    return [
      text(l.kpis[kpi.key]),
      kpi.value === null ? text(l.insufficient) : value(kpi.value),
      value(kpi.previous),
      ratio(kpi.change),
    ];
  }

  private pnl(data: DashboardDto, locale: Locale): ReportSectionDto {
    const l = REPORT_LABELS[locale];
    const currency = data.baseCurrency;
    const m = (v: string) => Money.of(v, currency);
    const e = data.pnl.expenses;
    const hasCostOfSales = !m(e.COST_OF_SALES).isZero();
    const gross = hasCostOfSales ? m(data.pnl.revenue).minus(m(e.COST_OF_SALES)) : null;
    const operatingCosts = m(e.OPERATING_EXPENSE).plus(m(e.NONE));
    const operating = gross?.minus(operatingCosts) ?? null;
    const net = m(data.pnl.revenue)
      .plus(m(data.pnl.otherIncome))
      .minus(sum(Object.values(e).map(m), currency));
    const row = (label: string, value: Money | null, sign: 1 | -1 = 1): ReportCell[] => [
      text(label),
      value === null
        ? text(l.insufficient)
        : amount((sign === -1 ? value.negate() : value).toString()),
      ratio(value === null ? null : this.share(value.toString(), data.pnl.revenue, sign)),
    ];
    return {
      title: l.sections.pnl ?? '',
      columns: [l.columns.item ?? '', l.columns.amount ?? '', l.columns.ofRevenue ?? ''],
      rows: [
        row(l.pnl.revenue ?? '', m(data.pnl.revenue)),
        row(l.pnl.costOfSales ?? '', m(e.COST_OF_SALES), -1),
        row(l.pnl.grossProfit ?? '', gross),
        row(l.pnl.operating ?? '', operatingCosts, -1),
        row(l.pnl.operatingProfit ?? '', operating),
        row(l.pnl.otherIncome ?? '', m(data.pnl.otherIncome)),
        row(l.pnl.financial ?? '', m(e.FINANCIAL), -1),
        row(l.pnl.tax ?? '', m(e.TAX), -1),
        row(l.pnl.other ?? '', m(e.OTHER), -1),
      ],
      total: row(l.pnl.netProfit ?? '', net),
    };
  }

  private aged(
    data: AgedBalanceDto,
    type: 'receivables' | 'payables',
    locale: Locale,
  ): Pick<ReportDto, 'sections' | 'notes'> {
    const l = REPORT_LABELS[locale];
    const buckets = type === 'receivables' ? data.aging : data.schedule;
    const names = type === 'receivables' ? l.aging : l.schedule;
    return {
      sections: [
        {
          title: l.sections.byBucket ?? '',
          columns: [l.columns.bucket ?? '', l.columns.amount ?? '', l.columns.count ?? ''],
          rows: buckets.map((b) => [
            text(names[b.key] ?? b.key),
            amount(b.converted),
            integer(b.count),
          ]),
          total: [text(l.total), amount(data.total), integer(data.documents.length)],
        },
        {
          title: l.sections.documents ?? '',
          columns: [
            l.columns.dueDate ?? '',
            (type === 'receivables' ? l.columns.customer : l.columns.supplier) ?? '',
            l.columns.reference ?? '',
            l.columns.daysLate ?? '',
            l.columns.currency ?? '',
            l.columns.remaining ?? '',
          ],
          rows: data.documents.map((d) => [
            date(d.dueDate),
            text(d.counterparty?.name ?? l.noCounterparty),
            text(d.reference),
            integer(d.daysPastDue > 0 ? d.daysPastDue : null),
            text(d.currency),
            amount(d.remaining),
          ]),
          total: null,
        },
      ],
      notes: [l.notes.outstanding ?? '', ...this.unconverted(data.unconvertedCurrencies, locale)],
    };
  }

  private total(values: string[], currency: string): string {
    return sum(
      values.map((v) => Money.of(v, currency)),
      currency,
    ).toString();
  }

  private share(value: string, of: string, sign: 1 | -1 = 1): string | null {
    const denominator = new Decimal(of);
    if (!denominator.isPositive() || denominator.isZero()) return null;
    return new Decimal(value)
      .times(sign)
      .div(denominator)
      .toDecimalPlaces(4, RoundingMode.HALF_UP)
      .toFixed(4);
  }

  private unconverted(currencies: string[], locale: Locale): string[] {
    return currencies.length > 0
      ? [`${REPORT_LABELS[locale].notes.unconverted ?? ''}${currencies.join(', ')}`]
      : [];
  }
}
