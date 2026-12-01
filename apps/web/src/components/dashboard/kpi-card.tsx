'use client';

import { type KpiDto } from '@financepilot/contracts';
import { ArrowDownRight, ArrowUpRight, Info, Minus } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { formatAmount, numberLocale } from '@/lib/money-format';
import { cn } from '@/lib/utils';

export function formatRatio(value: string, locale: string, signed = false): string {
  return new Intl.NumberFormat(numberLocale(locale), {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: signed ? 'exceptZero' : 'auto',
  }).format(Number(value));
}

/**
 * Carte d'indicateur : valeur, variation vs la période précédente (icône + signe + couleur selon
 * que la hausse est favorable), date de la valeur et définition dépliable (CDC §4.3).
 */
export function KpiCard({
  kpi,
  currency,
  previousLabel,
  hero = false,
}: {
  kpi: KpiDto;
  currency: string;
  previousLabel: string | null;
  hero?: boolean;
}) {
  const t = useTranslations('dashboard');
  const locale = useLocale();
  const format = useFormatter();
  const display = (value: string) =>
    kpi.unit === 'money' ? formatAmount(value, currency, locale) : formatRatio(value, locale);

  const direction = kpi.change === null ? 0 : Math.sign(Number(kpi.change));
  const favorable = direction === 0 ? null : direction > 0 === kpi.higherIsBetter;
  const DeltaIcon = direction > 0 ? ArrowUpRight : direction < 0 ? ArrowDownRight : Minus;
  const changeText =
    kpi.change === null
      ? null
      : kpi.unit === 'ratio'
        ? t('points', {
            value: new Intl.NumberFormat(numberLocale(locale), {
              maximumFractionDigits: 1,
              signDisplay: 'exceptZero',
            }).format(Number(kpi.change) * 100),
          })
        : formatRatio(kpi.change, locale, true);

  return (
    <article
      className={cn(
        'flex min-w-0 flex-col rounded-xl border bg-surface p-3 sm:p-4',
        hero && 'col-span-2 xl:col-span-1',
      )}
      aria-labelledby={`kpi-${kpi.key}`}
      data-testid={`kpi-${kpi.key}`}
    >
      <h3 id={`kpi-${kpi.key}`} className="text-sm font-medium text-muted-foreground">
        {t(`kpis.${kpi.key}.label`)}
      </h3>
      {kpi.value === null ? (
        <p className="mt-2 text-base font-semibold text-muted-foreground sm:text-lg">
          {t('insufficientData')}
          <span className="mt-0.5 block text-xs font-normal">
            {t(`unavailable.${kpi.unavailableReason ?? 'NOT_SUPPORTED'}`)}
          </span>
        </p>
      ) : (
        <p
          className={cn(
            'mt-1 font-semibold tracking-tight break-words',
            hero ? 'text-3xl' : 'text-lg sm:text-2xl',
          )}
          data-testid={`kpi-${kpi.key}-value`}
        >
          {display(kpi.value)}
        </p>
      )}
      {kpi.incomplete ? <p className="mt-1 text-xs text-warning">{t('incompleteValue')}</p> : null}
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
        {changeText !== null && previousLabel ? (
          <span
            className={cn(
              'inline-flex items-center gap-0.5 font-medium',
              favorable === true && 'text-success',
              favorable === false && 'text-danger',
            )}
          >
            <DeltaIcon aria-hidden="true" className="size-3.5" />
            {changeText}
          </span>
        ) : null}
        {kpi.previous !== null && previousLabel ? (
          <span>{t('versus', { value: display(kpi.previous) })}</span>
        ) : null}
        {kpi.kind === 'snapshot' && kpi.asOf ? (
          <span>
            {t('asOf', {
              date: format.dateTime(new Date(`${kpi.asOf}T12:00:00Z`), { dateStyle: 'medium' }),
            })}
          </span>
        ) : null}
      </div>
      <details className="group mt-auto pt-2 text-xs">
        <summary className="inline-flex cursor-pointer items-center gap-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Info aria-hidden="true" className="size-3.5" />
          {t('definition')}
        </summary>
        <p className="mt-1 text-muted-foreground">{t(`kpis.${kpi.key}.definition`)}</p>
      </details>
    </article>
  );
}
