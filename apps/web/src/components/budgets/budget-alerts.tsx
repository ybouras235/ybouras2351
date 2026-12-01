'use client';

import { type BudgetAlertDto } from '@financepilot/contracts';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useOrganization } from '@/components/session-context';
import { Link } from '@/i18n/navigation';
import { formatAmount, numberLocale } from '@/lib/money-format';
import { LineStatus } from './budget-status';

/** Alertes de dépassement de la période en cours (CDC §4.14, §4.18). */
export function BudgetAlerts({ alerts, limit }: { alerts: BudgetAlertDto[]; limit?: number }) {
  const t = useTranslations('budgets');
  const locale = useLocale();
  const format = useFormatter();
  const organization = useOrganization();
  const organizationCurrency = organization.baseCurrency;
  const shown = limit ? alerts.slice(0, limit) : alerts;
  const percent = (ratio: string | null) =>
    ratio === null
      ? '—'
      : new Intl.NumberFormat(numberLocale(locale), {
          style: 'percent',
          maximumFractionDigits: 0,
        }).format(Number(ratio));
  return (
    <section
      aria-labelledby="budget-alerts"
      className="rounded-xl border border-danger/30 bg-danger-soft/40 p-4"
    >
      <h2 id="budget-alerts" className="text-sm font-semibold">
        {t('alertsTitle', { count: alerts.length })}
      </h2>
      <ul className="mt-2 divide-y text-sm">
        {shown.map((alert) => (
          <li
            key={`${alert.budget.id}-${alert.category.id}`}
            className="flex flex-wrap items-center justify-between gap-2 py-2"
            data-testid="budget-alert"
          >
            <span>
              <bdi className="font-medium">{alert.category.name}</bdi>{' '}
              <span className="text-xs text-muted-foreground">
                ·{' '}
                <Link
                  href={`/o/${organization.id}/budgets/${alert.budget.id}`}
                  className="underline"
                >
                  <bdi>{alert.budget.name}</bdi>
                </Link>{' '}
                ·{' '}
                {format.dateTime(new Date(`${alert.period.start}T12:00:00Z`), {
                  month: 'long',
                  year: 'numeric',
                })}
              </span>
            </span>
            <span className="flex items-center gap-3 text-xs tabular-nums">
              {t('alertAmounts', {
                actual: formatAmount(alert.cell.actual, organizationCurrency, locale),
                budget: formatAmount(alert.cell.budget, organizationCurrency, locale),
                percent: percent(alert.cell.ratio),
              })}
              <LineStatus status={alert.cell.status} kind={alert.category.kind} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
