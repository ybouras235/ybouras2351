'use client';

import {
  AGING_BUCKETS,
  type AgedBalanceDto,
  type AgingBucket,
  type ScheduleBucket,
} from '@financepilot/contracts';
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, HandCoins } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { EmptyState } from '@/components/empty-state';
import { useOrganization } from '@/components/session-context';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { TableScroll } from '@/components/ui/table-scroll';
import { Link } from '@/i18n/navigation';
import { formatAmount } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';
import { cn } from '@/lib/utils';

/** Gravité croissante : l'icône et le libellé portent le sens, la couleur ne fait que le souligner. */
const AGING_TONE: Record<AgingBucket, { icon: typeof Clock; className: string }> = {
  notDue: { icon: CheckCircle2, className: 'text-success' },
  d1to30: { icon: Clock, className: 'text-warning' },
  d31to60: { icon: AlertTriangle, className: 'text-warning' },
  d61to90: { icon: AlertTriangle, className: 'text-danger' },
  over90: { icon: AlertTriangle, className: 'text-danger' },
};
const SCHEDULE_TONE: Record<ScheduleBucket, { icon: typeof Clock; className: string }> = {
  overdue: { icon: AlertTriangle, className: 'text-danger' },
  next7: { icon: CalendarClock, className: 'text-warning' },
  d8to30: { icon: Clock, className: 'text-foreground' },
  d31to60: { icon: Clock, className: 'text-muted-foreground' },
  later: { icon: Clock, className: 'text-muted-foreground' },
};

/**
 * Créances clients (balance âgée, CDC §4.11) ou dettes fournisseurs (échéancier, §4.12),
 * restant dû TTC à ce jour, converti en devise de base au taux du jour.
 */
export function AgedBalancePanel({ kind }: { kind: 'INVOICE' | 'BILL' }) {
  const t = useTranslations('agedBalance');
  const tKind = useTranslations(`agedBalance.${kind}`);
  const locale = useLocale();
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const organization = useOrganization();
  const [data] = useResource<AgedBalanceDto>(`/orgs/${organization.id}/aged-balance?kind=${kind}`);

  if (data.status === 'loading') return <p role="status">{t('loading')}</p>;
  if (data.status === 'error') return <Alert variant="error">{errorMessage(data.error)}</Alert>;
  const d = data.data;
  const money = (value: string) => formatAmount(value, d.baseCurrency, locale);
  const date = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), { dateStyle: 'medium' });
  const documentsPath = kind === 'INVOICE' ? 'revenues' : 'expenses';
  const tiles =
    kind === 'INVOICE'
      ? d.aging.map((b) => ({
          key: b.key,
          label: t(`aging.${b.key}`),
          tone: AGING_TONE[b.key],
          bucket: b,
        }))
      : d.schedule.map((b) => ({
          key: b.key,
          label: t(`schedule.${b.key}`),
          tone: SCHEDULE_TONE[b.key],
          bucket: b,
        }));

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">{tKind('total')}</p>
          <p className="text-3xl font-semibold tracking-tight" data-testid="aged-total">
            {money(d.total)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            {t('asOf', { date: date(d.asOf), currency: d.baseCurrency })}
          </p>
        </div>
      </div>

      {d.unconvertedCurrencies.length > 0 ? (
        <Alert variant="error">
          {t('unconverted', { currencies: d.unconvertedCurrencies.join(', ') })}{' '}
          <Link
            href={`/o/${organization.id}/settings/currencies`}
            className="font-medium underline"
          >
            {t('addRate')}
          </Link>
        </Alert>
      ) : null}

      <ul className="grid grid-cols-2 gap-3 md:grid-cols-5" aria-label={tKind('bucketsLabel')}>
        {tiles.map(({ key, label, tone, bucket }) => {
          const Icon = tone.icon;
          return (
            <li
              key={key}
              className="rounded-xl border bg-surface p-3"
              data-testid={`bucket-${key}`}
            >
              <p className={cn('flex items-center gap-1.5 text-xs font-medium', tone.className)}>
                <Icon aria-hidden="true" className="size-3.5" />
                {label}
              </p>
              <p className="mt-1 text-lg font-semibold">{money(bucket.converted)}</p>
              <p className="text-xs text-muted-foreground">
                {t('documentCount', { count: bucket.count })}
              </p>
            </li>
          );
        })}
      </ul>

      {d.documents.length === 0 ? (
        <EmptyState
          icon={HandCoins}
          title={tKind('emptyTitle')}
          description={tKind('emptyDescription')}
        />
      ) : (
        <>
          {kind === 'INVOICE' ? (
            <Card className="p-0">
              <h2 className="px-6 pt-5 text-base font-semibold">{t('byCustomer')}</h2>
              <TableScroll label={t('byCustomer')}>
                <table className="mt-3 w-full text-sm">
                  <caption className="sr-only">{t('byCustomer')}</caption>
                  <thead className="border-y bg-muted/50 text-xs text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-2 text-start font-medium">
                        {t('customer')}
                      </th>
                      {AGING_BUCKETS.map((b) => (
                        <th
                          key={b}
                          scope="col"
                          className="whitespace-nowrap px-4 py-2 text-end font-medium"
                        >
                          {t(`aging.${b}`)}
                        </th>
                      ))}
                      <th scope="col" className="px-4 py-2 text-end font-medium">
                        {t('total')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {d.byCounterparty.map((row) => (
                      <tr
                        key={row.counterparty?.id ?? 'none'}
                        data-testid={`aged-${row.counterparty?.name ?? 'none'}`}
                      >
                        <th scope="row" className="px-4 py-2 text-start font-medium">
                          {row.counterparty ? (
                            <Link
                              href={`/o/${organization.id}/${documentsPath}?counterpartyId=${row.counterparty.id}`}
                              className="hover:underline"
                            >
                              <bdi>{row.counterparty.name}</bdi>
                            </Link>
                          ) : (
                            <span className="text-muted-foreground">{tKind('noCounterparty')}</span>
                          )}
                        </th>
                        {AGING_BUCKETS.map((b) => (
                          <td
                            key={b}
                            className={cn(
                              'whitespace-nowrap px-4 py-2 text-end tabular-nums',
                              row.buckets[b] === '0.00' && 'text-muted-foreground',
                            )}
                          >
                            {row.buckets[b] === '0.00' ? '—' : money(row.buckets[b])}
                          </td>
                        ))}
                        <td className="whitespace-nowrap px-4 py-2 text-end font-semibold tabular-nums">
                          {money(row.total)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            </Card>
          ) : null}

          <Card className="p-0">
            <h2 className="px-6 pt-5 text-base font-semibold">{tKind('listTitle')}</h2>
            <TableScroll label={tKind('listTitle')}>
              <table className="mt-3 w-full text-sm">
                <caption className="sr-only">{tKind('listTitle')}</caption>
                <thead className="border-y bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-2 text-start font-medium">
                      {t('dueDate')}
                    </th>
                    <th scope="col" className="px-4 py-2 text-start font-medium">
                      {tKind('counterparty')}
                    </th>
                    <th
                      scope="col"
                      className="hidden px-4 py-2 text-start font-medium sm:table-cell"
                    >
                      {t('reference')}
                    </th>
                    <th scope="col" className="px-4 py-2 text-start font-medium">
                      {t('delay')}
                    </th>
                    <th scope="col" className="hidden px-4 py-2 text-end font-medium md:table-cell">
                      {t('total')}
                    </th>
                    <th scope="col" className="px-4 py-2 text-end font-medium">
                      {t('remaining')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {d.documents.map((doc) => (
                    <tr key={doc.id} data-testid={`aged-doc-${doc.reference ?? doc.id}`}>
                      <td className="whitespace-nowrap px-4 py-2 tabular-nums">
                        {date(doc.dueDate)}
                      </td>
                      <td className="px-4 py-2">
                        <bdi>{doc.counterparty?.name ?? tKind('noCounterparty')}</bdi>
                      </td>
                      <td className="hidden px-4 py-2 sm:table-cell">
                        <Link
                          href={`/o/${organization.id}/${documentsPath}?q=${encodeURIComponent(doc.reference ?? '')}`}
                          className="hover:underline"
                        >
                          {doc.reference ?? '—'}
                        </Link>
                      </td>
                      <td
                        className={cn(
                          'whitespace-nowrap px-4 py-2 text-xs',
                          doc.daysPastDue > 0 ? 'font-medium text-danger' : 'text-muted-foreground',
                        )}
                      >
                        {doc.daysPastDue > 0
                          ? t('daysLate', { days: doc.daysPastDue })
                          : doc.daysPastDue === 0
                            ? t('dueToday')
                            : t('daysLeft', { days: -doc.daysPastDue })}
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-2 text-end tabular-nums md:table-cell">
                        {formatAmount(doc.total, doc.currency, locale)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2 text-end font-medium tabular-nums">
                        {formatAmount(doc.remaining, doc.currency, locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          </Card>
        </>
      )}
      <p className="text-xs text-muted-foreground">{tKind('note')}</p>
    </div>
  );
}
