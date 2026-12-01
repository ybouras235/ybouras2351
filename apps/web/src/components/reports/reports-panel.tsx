'use client';

import {
  type BudgetSummaryDto,
  DASHBOARD_PERIODS,
  type DashboardPeriod,
  Permission,
  type ReportCell,
  type ReportDto,
  REPORT_TYPES,
  type ReportType,
} from '@financepilot/contracts';
import { Download, FileText } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useCan, useOrganization } from '@/components/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { TableScroll } from '@/components/ui/table-scroll';
import { usePathname, useRouter } from '@/i18n/navigation';
import { formatAmount, numberLocale } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';
import { cn } from '@/lib/utils';

/** Rapports qui décrivent une situation à date (pas de période à choisir). */
const SNAPSHOT: readonly ReportType[] = ['receivables', 'payables', 'budgetVsActual'];

export function ReportsPanel() {
  const t = useTranslations('reports');
  const tPeriods = useTranslations('dashboard.periods');
  const locale = useLocale();
  const errorMessage = useApiErrorMessage();
  const organization = useOrganization();
  const canExport = useCan(Permission.DATA_EXPORT);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const id = useId();

  const rawType = searchParams.get('type') ?? 'summary';
  const type: ReportType = (REPORT_TYPES as readonly string[]).includes(rawType)
    ? (rawType as ReportType)
    : 'summary';
  const rawPeriod = searchParams.get('period') ?? 'month';
  const period: DashboardPeriod = (DASHBOARD_PERIODS as readonly string[]).includes(rawPeriod)
    ? (rawPeriod as DashboardPeriod)
    : 'month';
  const from = searchParams.get('from') ?? '';
  const to = searchParams.get('to') ?? '';
  const budgetId = searchParams.get('budgetId') ?? '';
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftTo, setDraftTo] = useState(to);

  const update = (changes: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    router.replace(`${pathname}?${next.toString()}`, { scroll: false });
  };

  const params = new URLSearchParams({ locale });
  if (!SNAPSHOT.includes(type)) {
    params.set('period', period);
    if (period === 'custom') {
      params.set('from', from);
      params.set('to', to);
    }
  }
  if (type === 'budgetVsActual' && budgetId) params.set('budgetId', budgetId);
  const ready = SNAPSHOT.includes(type) || period !== 'custom' || (from !== '' && to !== '');
  const base = `/orgs/${organization.id}/reports/${type}`;
  const [report] = useResource<ReportDto>(ready ? `${base}?${params.toString()}` : null);
  const [budgets] = useResource<BudgetSummaryDto[]>(
    type === 'budgetVsActual' ? `/orgs/${organization.id}/budgets?includeArchived=true` : null,
  );
  const file = (format: 'pdf' | 'csv' | 'xlsx') =>
    `/api/v1${base}?${params.toString()}&format=${format}`;

  return (
    <div className="grid gap-6 lg:grid-cols-[16rem_1fr]">
      <nav aria-label={t('listLabel')}>
        <ul className="flex flex-col gap-1">
          {REPORT_TYPES.map((key) => (
            <li key={key}>
              <button
                type="button"
                aria-current={key === type ? 'page' : undefined}
                onClick={() => {
                  update({ type: key });
                }}
                className={cn(
                  'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-start text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  key === type && 'bg-accent font-medium text-accent-foreground',
                )}
              >
                <FileText aria-hidden="true" className="size-4 shrink-0" />
                {t(`types.${key}`)}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div className="flex min-w-0 flex-col gap-4">
        <Card className="flex flex-wrap items-end justify-between gap-3 p-4">
          <div className="flex flex-wrap items-end gap-3">
            {SNAPSHOT.includes(type) ? null : (
              <div className="flex flex-col gap-1 text-sm">
                <label htmlFor={`${id}-period`} className="font-medium">
                  {t('period')}
                </label>
                <Select
                  id={`${id}-period`}
                  value={period}
                  onChange={(e) => {
                    update({ period: e.target.value });
                  }}
                >
                  {DASHBOARD_PERIODS.map((p) => (
                    <option key={p} value={p}>
                      {tPeriods(p)}
                    </option>
                  ))}
                </Select>
              </div>
            )}
            {!SNAPSHOT.includes(type) && period === 'custom' ? (
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  update({ from: draftFrom, to: draftTo });
                }}
              >
                <div className="flex flex-col gap-1 text-sm">
                  <label htmlFor={`${id}-from`} className="font-medium">
                    {t('from')}
                  </label>
                  <Input
                    id={`${id}-from`}
                    type="date"
                    value={draftFrom}
                    onChange={(e) => {
                      setDraftFrom(e.target.value);
                    }}
                  />
                </div>
                <div className="flex flex-col gap-1 text-sm">
                  <label htmlFor={`${id}-to`} className="font-medium">
                    {t('to')}
                  </label>
                  <Input
                    id={`${id}-to`}
                    type="date"
                    value={draftTo}
                    onChange={(e) => {
                      setDraftTo(e.target.value);
                    }}
                  />
                </div>
                <Button
                  type="submit"
                  variant="outline"
                  disabled={!draftFrom || !draftTo || draftTo < draftFrom}
                >
                  {t('apply')}
                </Button>
              </form>
            ) : null}
            {type === 'budgetVsActual' && budgets.status === 'success' ? (
              <div className="flex flex-col gap-1 text-sm">
                <label htmlFor={`${id}-budget`} className="font-medium">
                  {t('budget')}
                </label>
                <Select
                  id={`${id}-budget`}
                  value={budgetId}
                  onChange={(e) => {
                    update({ budgetId: e.target.value });
                  }}
                >
                  <option value="">{t('activeBudget')}</option>
                  {budgets.data.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}
          </div>
          {canExport && report.status === 'success' ? (
            <div className="flex flex-wrap gap-2" role="group" aria-label={t('download')}>
              {(['pdf', 'csv', 'xlsx'] as const).map((format) => (
                <a
                  key={format}
                  href={file(format)}
                  download
                  aria-label={t(`downloadAs.${format}`)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border bg-surface px-3 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <Download aria-hidden="true" className="size-4" />
                  {format === 'xlsx' ? 'Excel' : format.toUpperCase()}
                </a>
              ))}
            </div>
          ) : null}
        </Card>

        {!ready ? <p className="text-sm text-muted-foreground">{t('chooseDates')}</p> : null}
        {report.status === 'loading' && ready ? <p role="status">{t('loading')}</p> : null}
        {report.status === 'error' ? (
          <Alert variant="error">{errorMessage(report.error)}</Alert>
        ) : null}
        {report.status === 'success' ? (
          <ReportPreview report={report.data} locale={locale} />
        ) : null}
      </div>
    </div>
  );
}

function ReportPreview({ report, locale }: { report: ReportDto; locale: string }) {
  const format = useFormatter();
  const display = (cell: ReportCell): string => {
    if (cell.value === null) return '—';
    switch (cell.kind) {
      case 'text':
        return cell.value;
      case 'amount':
        return formatAmount(cell.value, report.currency, locale);
      case 'ratio':
        return new Intl.NumberFormat(numberLocale(locale), {
          style: 'percent',
          maximumFractionDigits: 1,
        }).format(Number(cell.value));
      case 'date':
        return format.dateTime(new Date(`${cell.value}T12:00:00Z`), { dateStyle: 'medium' });
      case 'integer':
        return format.number(cell.value);
    }
  };
  const numeric = (cell: ReportCell) => cell.kind !== 'text' && cell.kind !== 'date';

  return (
    <Card className="flex flex-col gap-5" data-testid="report-preview">
      <header className="border-b-2 border-primary pb-3">
        <p className="text-sm text-muted-foreground">
          <bdi>{report.organization}</bdi>
        </p>
        <h2 className="text-xl font-semibold">{report.title}</h2>
        <p
          className="mt-1 flex flex-wrap gap-x-4 text-sm text-muted-foreground"
          data-testid="report-meta"
        >
          <span>{report.periodLabel}</span>
          <span className="font-medium text-foreground">{report.currency}</span>
          <span>{report.generatedAt}</span>
        </p>
      </header>
      {report.sections.map((section) => (
        <section key={section.title} className="min-w-0">
          <TableScroll label={section.title}>
            <table className="w-full text-sm">
              <caption className="mb-2 text-start text-base font-semibold">{section.title}</caption>
              <thead className="border-y bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  {section.columns.map((column, i) => (
                    <th
                      key={column}
                      scope="col"
                      className={cn('px-3 py-2 font-medium', i === 0 ? 'text-start' : 'text-end')}
                    >
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y">
                {section.rows.map((row, r) => (
                  <tr key={r}>
                    {row.map((cell, i) =>
                      i === 0 ? (
                        <th key={i} scope="row" className="px-3 py-2 text-start font-normal">
                          <bdi>{display(cell)}</bdi>
                        </th>
                      ) : (
                        <td
                          key={i}
                          className={cn(
                            'whitespace-nowrap px-3 py-2',
                            numeric(cell) ? 'text-end tabular-nums' : 'text-start',
                          )}
                        >
                          {display(cell)}
                        </td>
                      ),
                    )}
                  </tr>
                ))}
              </tbody>
              {section.total ? (
                <tfoot className="border-t-2 font-semibold">
                  <tr>
                    {section.total.map((cell, i) => (
                      <td
                        key={i}
                        className={cn(
                          'whitespace-nowrap px-3 py-2',
                          i > 0 && numeric(cell) ? 'text-end tabular-nums' : 'text-start',
                        )}
                      >
                        {display(cell)}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              ) : null}
            </table>
          </TableScroll>
        </section>
      ))}
      {report.notes.length > 0 ? (
        <div className="space-y-1 text-xs text-muted-foreground">
          {report.notes.map((note) => (
            <p key={note}>{note}</p>
          ))}
        </div>
      ) : null}
    </Card>
  );
}
