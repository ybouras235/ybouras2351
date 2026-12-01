'use client';

import { FORECAST_HORIZONS, type ForecastDto } from '@financepilot/contracts';
import { AlertTriangle } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useOrganization } from '@/components/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { TableScroll } from '@/components/ui/table-scroll';
import { Link } from '@/i18n/navigation';
import { formatAmount } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';
import { cn } from '@/lib/utils';
import { ForecastChart } from './forecast-chart';

/** Prévision de trésorerie (CDC §4.15) : réel, échéances connues et estimations bien distincts. */
export function ForecastPanel() {
  const t = useTranslations('forecast');
  const locale = useLocale();
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const organization = useOrganization();
  const id = useId();
  const [horizon, setHorizon] = useState<(typeof FORECAST_HORIZONS)[number]>('90');
  const [customTo, setCustomTo] = useState('');
  const [applied, setApplied] = useState('');
  const query =
    horizon === 'custom' ? (applied ? `horizon=custom&to=${applied}` : null) : `horizon=${horizon}`;
  const [data] = useResource<ForecastDto>(
    query ? `/orgs/${organization.id}/cash-forecast?${query}` : null,
  );
  const date = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), { dateStyle: 'medium' });

  return (
    <Card className="flex flex-col gap-5" aria-labelledby={`${id}-title`}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id={`${id}-title`} className="text-lg font-semibold">
            {t('title')}
          </h2>
          <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
        </div>
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            setApplied(customTo);
          }}
        >
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor={`${id}-horizon`} className="font-medium">
              {t('horizon')}
            </label>
            <Select
              id={`${id}-horizon`}
              value={horizon}
              onChange={(e) => {
                setHorizon(e.target.value as typeof horizon);
              }}
            >
              {FORECAST_HORIZONS.map((h) => (
                <option key={h} value={h}>
                  {h === 'custom' ? t('customHorizon') : t('days', { days: Number(h) })}
                </option>
              ))}
            </Select>
          </div>
          {horizon === 'custom' ? (
            <>
              <div className="flex flex-col gap-1 text-sm">
                <label htmlFor={`${id}-to`} className="font-medium">
                  {t('until')}
                </label>
                <Input
                  id={`${id}-to`}
                  type="date"
                  value={customTo}
                  onChange={(e) => {
                    setCustomTo(e.target.value);
                  }}
                />
              </div>
              <Button type="submit" variant="outline" disabled={!customTo}>
                {t('apply')}
              </Button>
            </>
          ) : null}
        </form>
      </div>

      {data.status === 'loading' && query ? <p role="status">{t('loading')}</p> : null}
      {data.status === 'error' ? <Alert variant="error">{errorMessage(data.error)}</Alert> : null}
      {data.status === 'success' ? (
        <ForecastBody data={data.data} locale={locale} date={date} />
      ) : null}
    </Card>
  );
}

function ForecastBody({
  data,
  locale,
  date,
}: {
  data: ForecastDto;
  locale: string;
  date: (value: string) => string;
}) {
  const t = useTranslations('forecast');
  const organization = useOrganization();
  const money = (value: string) => formatAmount(value, data.baseCurrency, locale);
  const prudent = data.scenarios.find((s) => s.key === 'prudent');
  const central = data.scenarios.find((s) => s.key === 'central');
  const alertScenario =
    data.scenarios.find((s) => s.key === 'central' && s.lowBalanceDate) ??
    data.scenarios.find((s) => s.lowBalanceDate);

  return (
    <>
      {data.startBalance === null ? <Alert variant="info">{t('noAccount')}</Alert> : null}
      {data.unconvertedCurrencies.length > 0 ? (
        <Alert variant="error">
          {t('unconverted', { currencies: data.unconvertedCurrencies.join(', ') })}
        </Alert>
      ) : null}
      {alertScenario?.lowBalanceDate ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-danger/40 bg-danger-soft/50 p-3 text-sm"
          data-testid="low-balance-alert"
        >
          <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-danger" />
          <p>
            {t('lowBalance', {
              scenario: t(`scenarios.${alertScenario.key}`),
              date: date(alertScenario.lowBalanceDate),
              threshold: data.threshold ? money(data.threshold) : money('0'),
            })}{' '}
            {data.threshold ? null : (
              <Link href={`/o/${organization.id}/settings`} className="underline">
                {t('setThreshold')}
              </Link>
            )}
          </p>
        </div>
      ) : null}

      <div
        className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground"
        aria-hidden="true"
      >
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-5 bg-series-1" />
          {t('legend.actual')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0 w-5 border-t-2 border-dashed border-series-1" />
          {t('legend.central')}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-5 rounded-sm bg-series-1/15" />
          {t('legend.range')}
        </span>
        {data.threshold ? (
          <span className="inline-flex items-center gap-1.5">
            <span className="h-0.5 w-5 bg-danger" />
            {t('legend.threshold')}
          </span>
        ) : null}
      </div>
      <ForecastChart
        points={data.points}
        currency={data.baseCurrency}
        threshold={data.threshold}
        summary={t('chartSummary', {
          start: money(data.startBalance ?? '0'),
          end: money(central?.endBalance ?? '0'),
          date: date(data.to),
          prudent: money(prudent?.endBalance ?? '0'),
        })}
      />

      <TableScroll label={t('scenariosTitle')}>
        <table className="w-full text-sm">
          <caption className="mb-2 text-start text-base font-semibold">
            {t('scenariosTitle', { date: date(data.to) })}
          </caption>
          <thead className="border-y bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 text-start font-medium">
                {t('scenario')}
              </th>
              <th scope="col" className="px-3 py-2 text-end font-medium">
                {t('start')}
              </th>
              <th scope="col" className="px-3 py-2 text-end font-medium">
                {t('knownIn')}
              </th>
              <th scope="col" className="px-3 py-2 text-end font-medium">
                {t('knownOut')}
              </th>
              <th scope="col" className="px-3 py-2 text-end font-medium">
                {t('estimatedIn')}
              </th>
              <th scope="col" className="px-3 py-2 text-end font-medium">
                {t('estimatedOut')}
              </th>
              <th scope="col" className="px-3 py-2 text-end font-medium">
                {t('end')}
              </th>
              <th scope="col" className="px-3 py-2 text-end font-medium">
                {t('min')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {data.scenarios.map((s) => (
              <tr
                key={s.key}
                data-testid={`scenario-${s.key}`}
                className={cn(s.key === 'central' && 'font-medium')}
              >
                <th scope="row" className="px-3 py-2 text-start">
                  {t(`scenarios.${s.key}`)}
                </th>
                <td className="whitespace-nowrap px-3 py-2 text-end tabular-nums">
                  {money(data.startBalance ?? '0')}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-end tabular-nums">
                  +{money(s.knownIn)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-end tabular-nums">
                  −{money(s.knownOut)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-end tabular-nums text-muted-foreground">
                  +{money(s.estimatedIn)}
                </td>
                <td className="whitespace-nowrap px-3 py-2 text-end tabular-nums text-muted-foreground">
                  −{money(s.estimatedOut)}
                </td>
                <td
                  className="whitespace-nowrap px-3 py-2 text-end font-semibold tabular-nums"
                  data-testid={`scenario-${s.key}-end`}
                >
                  {money(s.endBalance)}
                </td>
                <td
                  className={cn(
                    'whitespace-nowrap px-3 py-2 text-end tabular-nums',
                    s.lowBalanceDate && 'text-danger',
                  )}
                >
                  {money(s.minBalance)}
                  <div className="text-xs font-normal text-muted-foreground">{date(s.minDate)}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TableScroll>

      <details className="text-sm">
        <summary className="cursor-pointer font-medium">
          {t('knownTitle', { count: data.knownItems.length })}
        </summary>
        {data.knownItems.length === 0 ? (
          <p className="mt-2 text-muted-foreground">{t('noKnown')}</p>
        ) : (
          <TableScroll label={t('knownTitle', { count: data.knownItems.length })}>
            <table className="mt-2 w-full text-sm">
              <thead className="border-y bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-3 py-2 text-start font-medium">
                    {t('dueDate')}
                  </th>
                  <th scope="col" className="px-3 py-2 text-start font-medium">
                    {t('item')}
                  </th>
                  <th scope="col" className="px-3 py-2 text-end font-medium">
                    {t('amount')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {data.knownItems.map((item, index) => (
                  <tr key={`${item.kind}-${item.dueDate}-${String(index)}`}>
                    <td className="whitespace-nowrap px-3 py-2">
                      {date(item.dueDate)}
                      {item.overdue ? (
                        <span className="ms-2 text-xs text-danger">{t('overdue')}</span>
                      ) : null}
                    </td>
                    <td className="px-3 py-2">
                      <span className="text-xs text-muted-foreground">
                        {t(`kinds.${item.kind}`)}
                      </span>{' '}
                      <bdi>{[item.label, item.counterparty].filter(Boolean).join(' · ')}</bdi>
                    </td>
                    <td
                      className={cn(
                        'whitespace-nowrap px-3 py-2 text-end tabular-nums',
                        !item.converted.startsWith('-') && 'text-success',
                      )}
                    >
                      {item.converted.startsWith('-')
                        ? money(item.converted)
                        : `+${money(item.converted)}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        )}
      </details>
      <div className="space-y-1 text-xs text-muted-foreground">
        <p>{t('methodActual')}</p>
        <p>{t('methodKnown')}</p>
        <p>
          {t('methodEstimated', {
            from: date(data.estimateBasis.from),
            to: date(data.estimateBasis.to),
            dailyIn: money(data.estimateBasis.dailyIn),
            dailyOut: money(data.estimateBasis.dailyOut),
          })}
        </p>
        <p>{t('methodScenarios')}</p>
      </div>
    </>
  );
}
