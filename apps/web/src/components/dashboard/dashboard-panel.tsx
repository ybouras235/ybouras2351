'use client';

import {
  type BudgetAlertDto,
  type BudgetSummaryDto,
  type DashboardBreakdownRowDto,
  type DashboardDto,
  type DashboardPeriod,
  DASHBOARD_PERIODS,
  type KpiKey,
  type OutstandingDto,
  Permission,
} from '@financepilot/contracts';
import { AlertTriangle, BarChart3, Clock } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { type ReactNode } from 'react';
import { useCan, useOrganization } from '@/components/session-context';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { TableScroll } from '@/components/ui/table-scroll';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { formatAmount } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';
import { BudgetAlerts } from '@/components/budgets/budget-alerts';
import { BarList } from './bar-list';
import { bucketLabel, toPlot } from './chart-utils';
import { KpiCard } from './kpi-card';
import { PeriodFilter, type PeriodState } from './period-filter';
import { TimeChart } from './time-chart';

const GROUPS: { key: 'result' | 'cash' | 'position'; kpis: KpiKey[] }[] = [
  {
    key: 'result',
    kpis: [
      'revenue',
      'revenueGrowth',
      'expenses',
      'netProfit',
      'grossProfit',
      'operatingProfit',
      'grossMargin',
      'netMargin',
    ],
  },
  { key: 'cash', kpis: ['cashAvailable', 'cashIn', 'cashOut', 'netCashFlow'] },
  { key: 'position', kpis: ['receivables', 'payables', 'workingCapital', 'liquidityRatio'] },
];

/** Tableau de bord : filtres de période dans l'URL, indicateurs, graphiques et ventilations. */
export function DashboardPanel() {
  const t = useTranslations('dashboard');
  const locale = useLocale();
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const organization = useOrganization();
  const canReadDocuments = useCan(Permission.DOCUMENTS_READ);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const rawPeriod = searchParams.get('period') ?? 'month';
  const state: PeriodState = {
    period: (DASHBOARD_PERIODS as readonly string[]).includes(rawPeriod)
      ? (rawPeriod as DashboardPeriod)
      : 'month',
    from: searchParams.get('from') ?? '',
    to: searchParams.get('to') ?? '',
    compare: searchParams.get('compare') !== 'none',
  };
  const query = new URLSearchParams({
    period: state.period,
    compare: state.compare ? 'previous' : 'none',
  });
  if (state.period === 'custom') {
    query.set('from', state.from);
    query.set('to', state.to);
  }
  const ready = state.period !== 'custom' || (state.from !== '' && state.to !== '');
  const [resource] = useResource<DashboardDto>(
    ready ? `/orgs/${organization.id}/dashboard?${query.toString()}` : null,
  );

  const update = (next: PeriodState) => {
    const params = new URLSearchParams();
    if (next.period !== 'month') params.set('period', next.period);
    if (next.period === 'custom' && next.from && next.to) {
      params.set('from', next.from);
      params.set('to', next.to);
    }
    if (!next.compare) params.set('compare', 'none');
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const date = (value: string, style: 'medium' | 'long' = 'medium') =>
    format.dateTime(new Date(`${value}T12:00:00Z`), { dateStyle: style });
  const range = (from: string, to: string) =>
    from === to ? date(from) : t('range', { from: date(from), to: date(to) });

  return (
    <div className="flex flex-col gap-6">
      <PeriodFilter
        key={`${state.period}-${state.from}-${state.to}`}
        value={state}
        onChange={update}
      />

      {!ready ? <p className="text-sm text-muted-foreground">{t('chooseDates')}</p> : null}
      {resource.status === 'loading' && ready ? (
        <p role="status" className="text-sm">
          {t('loading')}
        </p>
      ) : null}
      {resource.status === 'error' ? (
        <Alert variant="error">{errorMessage(resource.error)}</Alert>
      ) : null}

      {resource.status === 'success' ? (
        <DashboardBody
          data={resource.data}
          range={range}
          date={date}
          canReadDocuments={canReadDocuments}
          organizationId={organization.id}
          locale={locale}
        />
      ) : null}
    </div>
  );
}

function DashboardBody({
  data,
  range,
  date,
  canReadDocuments,
  organizationId,
  locale,
}: {
  data: DashboardDto;
  range: (from: string, to: string) => string;
  date: (value: string, style?: 'medium' | 'long') => string;
  canReadDocuments: boolean;
  organizationId: string;
  locale: string;
}) {
  const t = useTranslations('dashboard');
  const money = (value: string) => formatAmount(value, data.baseCurrency, locale);
  const previousLabel = data.previous ? range(data.previous.from, data.previous.to) : null;
  const byKey = new Map(data.kpis.map((kpi) => [kpi.key, kpi]));
  const labels = data.series.map((b) => bucketLabel(b.start, data.granularity, locale));
  const longLabels = data.series.map((b) => range(b.start, b.end));
  const cashSeries = data.series.filter((b) => b.cash !== null);
  const nameOf = (fallbackNone: string) => (row: DashboardBreakdownRowDto) =>
    row.type === 'other' ? t('others') : row.type === 'none' ? fallbackNone : (row.name ?? '—');

  return (
    <>
      <p className="-mt-3 text-sm text-muted-foreground" data-testid="dashboard-period">
        {t('periodSummary', {
          range: range(data.period.from, data.period.to),
          currency: data.baseCurrency,
        })}
        {previousLabel ? ` · ${t('comparedTo', { range: previousLabel })}` : ''}
      </p>

      {data.unconvertedCurrencies.length > 0 ? (
        <Alert variant="error">
          {t('unconverted', { currencies: data.unconvertedCurrencies.join(', ') })}{' '}
          <Link href={`/o/${organizationId}/settings/currencies`} className="font-medium underline">
            {t('addRate')}
          </Link>
        </Alert>
      ) : null}

      {GROUPS.map((group) => (
        <section
          key={group.key}
          aria-labelledby={`group-${group.key}`}
          className="flex flex-col gap-3"
        >
          <div>
            <h2 id={`group-${group.key}`} className="text-lg font-semibold">
              {t(`groups.${group.key}.title`)}
            </h2>
            <p className="text-xs text-muted-foreground">{t(`groups.${group.key}.basis`)}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {group.kpis.map((key) => {
              const kpi = byKey.get(key);
              return kpi ? (
                <KpiCard
                  key={key}
                  kpi={kpi}
                  currency={data.baseCurrency}
                  previousLabel={previousLabel}
                  hero={key === 'revenue'}
                />
              ) : null;
            })}
          </div>
        </section>
      ))}

      <div className="grid gap-4 xl:grid-cols-2">
        <ChartCard
          title={t('charts.revenueExpenses')}
          legend={[
            { color: '--series-1', label: t('charts.revenue') },
            { color: '--series-2', label: t('charts.expenses') },
          ]}
          table={
            <DataTable
              caption={t('charts.revenueExpenses')}
              headers={[t('charts.period'), t('charts.revenue'), t('charts.expenses')]}
              rows={data.series.map((b, i) => [
                longLabels[i] ?? '',
                money(b.revenue),
                money(b.expenses),
              ])}
            />
          }
        >
          <TimeChart
            mode="columns"
            labels={labels}
            longLabels={longLabels}
            summary={t('charts.revenueExpensesSummary', {
              revenue: money(byKey.get('revenue')?.value ?? '0'),
              expenses: money(byKey.get('expenses')?.value ?? '0'),
            })}
            series={[
              {
                key: 'revenue',
                label: t('charts.revenue'),
                color: '--series-1',
                values: data.series.map((b) => toPlot(b.revenue)),
                formatted: data.series.map((b) => money(b.revenue)),
              },
              {
                key: 'expenses',
                label: t('charts.expenses'),
                color: '--series-2',
                values: data.series.map((b) => toPlot(b.expenses)),
                formatted: data.series.map((b) => money(b.expenses)),
              },
            ]}
          />
        </ChartCard>

        <ChartCard
          title={t('charts.cash')}
          table={
            <DataTable
              caption={t('charts.cash')}
              headers={[t('charts.endOf'), t('charts.cashBalance')]}
              rows={cashSeries.map((b) => [date(b.end), money(b.cash ?? '0')])}
            />
          }
        >
          {cashSeries.length === 0 ? (
            <Empty>{t('charts.noCash')}</Empty>
          ) : (
            <TimeChart
              mode="line"
              labels={labels}
              longLabels={data.series.map((b) => t('charts.endOfDate', { date: date(b.end) }))}
              summary={t('charts.cashSummary', {
                value: money(cashSeries.at(-1)?.cash ?? '0'),
                date: date(cashSeries.at(-1)?.end ?? data.today),
              })}
              series={[
                {
                  key: 'cash',
                  label: t('charts.cashBalance'),
                  color: '--series-1',
                  values: data.series.map((b) => (b.cash === null ? null : toPlot(b.cash))),
                  formatted: data.series.map((b) => (b.cash === null ? null : money(b.cash))),
                },
              ]}
            />
          )}
        </ChartCard>

        <ChartCard title={t('charts.expensesByCategory')}>
          {data.expensesByCategory.length === 0 ? (
            <Empty>{t('charts.noExpenses')}</Empty>
          ) : (
            <BarList
              label={t('charts.expensesByCategory')}
              rows={data.expensesByCategory}
              nameOf={nameOf(t('uncategorized'))}
              format={money}
            />
          )}
        </ChartCard>

        <ChartCard title={t('charts.revenueByCustomer')}>
          {data.revenueByCustomer.length === 0 ? (
            <Empty>{t('charts.noRevenue')}</Empty>
          ) : (
            <BarList
              label={t('charts.revenueByCustomer')}
              rows={data.revenueByCustomer}
              nameOf={nameOf(t('noCustomer'))}
              format={money}
            />
          )}
        </ChartCard>

        <ChartCard title={t('charts.overdue')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <OutstandingTile
              title={t('receivablesTile')}
              value={data.receivables}
              money={money}
              href={canReadDocuments ? `/o/${organizationId}/revenues?status=OVERDUE` : null}
            />
            <OutstandingTile
              title={t('payablesTile')}
              value={data.payables}
              money={money}
              href={canReadDocuments ? `/o/${organizationId}/expenses?status=OVERDUE` : null}
            />
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            {t('overdueNote', { date: date(data.today) })}
          </p>
        </ChartCard>

        <ChartCard title={t('charts.budget')}>
          <BudgetCard organizationId={organizationId} />
        </ChartCard>
      </div>
    </>
  );
}

function ChartCard({
  title,
  legend,
  table,
  children,
}: {
  title: string;
  legend?: { color: string; label: string }[];
  table?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations('dashboard');
  return (
    <Card className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {legend ? (
          <ul className="flex flex-wrap gap-3 text-xs text-muted-foreground">
            {legend.map((item) => (
              <li key={item.label} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className="size-2.5 rounded-sm"
                  style={{ background: `var(${item.color})` }}
                />
                {item.label}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
      {children}
      {table ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-xs text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {t('showData')}
          </summary>
          <div className="mt-2">{table}</div>
        </details>
      ) : null}
    </Card>
  );
}

function DataTable({
  caption,
  headers,
  rows,
}: {
  caption: string;
  headers: string[];
  rows: string[][];
}) {
  return (
    <TableScroll label={caption}>
      <table className="w-full text-xs">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-muted-foreground">
          <tr>
            {headers.map((header, i) => (
              <th
                key={header}
                scope="col"
                className={
                  i === 0 ? 'px-2 py-1 text-start font-medium' : 'px-2 py-1 text-end font-medium'
                }
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row) => (
            <tr key={row[0]}>
              {row.map((cell, i) => (
                <td
                  key={`${String(i)}-${cell}`}
                  className={i === 0 ? 'px-2 py-1' : 'px-2 py-1 text-end tabular-nums'}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </TableScroll>
  );
}

function Empty({ children, icon }: { children: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">
      {icon}
      {children}
    </div>
  );
}

function OutstandingTile({
  title,
  value,
  money,
  href,
}: {
  title: string;
  value: OutstandingDto;
  money: (value: string) => string;
  href: string | null;
}) {
  const t = useTranslations('dashboard');
  return (
    <div className="rounded-lg border p-3">
      <p className="text-sm text-muted-foreground">{title}</p>
      <p className="mt-1 text-xl font-semibold">{money(value.total)}</p>
      <p className="mt-2 flex items-center gap-1.5 text-sm">
        {value.overdueCount > 0 ? (
          <AlertTriangle aria-hidden="true" className="size-4 text-danger" />
        ) : (
          <Clock aria-hidden="true" className="size-4 text-muted-foreground" />
        )}
        <span>
          {t('overdueAmount', { amount: money(value.overdue), count: value.overdueCount })}
        </span>
      </p>
      {href && value.overdueCount > 0 ? (
        <Link href={href} className="mt-1 inline-block text-xs underline">
          {t('seeOverdue')}
        </Link>
      ) : null}
    </div>
  );
}

/** Budget et réel : alertes de la période en cours des budgets actifs (CDC §4.3, §4.14). */
function BudgetCard({ organizationId }: { organizationId: string }) {
  const t = useTranslations('dashboard');
  const [alerts] = useResource<BudgetAlertDto[]>(`/orgs/${organizationId}/budgets/alerts`);
  const [budgets] = useResource<BudgetSummaryDto[]>(`/orgs/${organizationId}/budgets`);
  if (alerts.status !== 'success' || budgets.status !== 'success') return null;
  const active = budgets.data.filter((b) => b.status === 'ACTIVE');
  const link = (
    <Link href={`/o/${organizationId}/budgets`} className="text-xs underline">
      {active.length > 0 ? t('charts.seeBudgets') : t('charts.createBudget')}
    </Link>
  );
  if (alerts.data.length > 0) {
    return (
      <div className="flex flex-col gap-2">
        <BudgetAlerts alerts={alerts.data} limit={4} />
        {link}
      </div>
    );
  }
  return (
    <Empty icon={<BarChart3 aria-hidden="true" className="size-5" />}>
      {active.length > 0
        ? t('charts.budgetOnTrack', { count: active.length })
        : t('charts.noActiveBudget')}
      {link}
    </Empty>
  );
}
