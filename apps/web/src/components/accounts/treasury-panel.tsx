'use client';

import {
  type FinancialAccountDto,
  Permission,
  type TreasurySummaryDto,
} from '@financepilot/contracts';
import { Landmark, Pencil, Plus } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { useCan, useOrganization } from '@/components/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TableScroll } from '@/components/ui/table-scroll';
import { Link } from '@/i18n/navigation';
import { formatAmount, formatRate } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';
import { cn } from '@/lib/utils';
import { AccountFormDialog } from './account-form-dialog';

export function TreasuryPanel() {
  const t = useTranslations('accounts');
  const tTypes = useTranslations('accountTypes');
  const locale = useLocale();
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const organization = useOrganization();
  const canWrite = useCan(Permission.ACCOUNTS_WRITE);
  const base = `/orgs/${organization.id}`;
  const [accounts, reloadAccounts] = useResource<FinancialAccountDto[]>(`${base}/accounts`);
  const [summary, reloadSummary] = useResource<TreasurySummaryDto>(`${base}/accounts/summary`);
  const [editing, setEditing] = useState<FinancialAccountDto | 'new' | null>(null);

  const reload = () => {
    reloadAccounts();
    reloadSummary();
  };

  return (
    <div className="flex flex-col gap-6">
      <Card aria-labelledby="treasury-total">
        <h2 id="treasury-total" className="text-sm font-medium text-muted-foreground">
          {t('available')}
        </h2>
        {summary.status === 'error' ? (
          <Alert variant="error" className="mt-3">
            {errorMessage(summary.error)}
          </Alert>
        ) : null}
        {summary.status === 'success' ? (
          <>
            <p
              className="mt-1 text-3xl font-semibold tracking-tight tabular-nums"
              data-testid="treasury-total"
            >
              {summary.data.total === null
                ? t('noAccount')
                : formatAmount(summary.data.total, summary.data.baseCurrency, locale)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {t('definition', {
                date: format.dateTime(new Date(`${summary.data.asOf}T12:00:00Z`), {
                  dateStyle: 'long',
                }),
                currency: summary.data.baseCurrency,
              })}
            </p>
            {summary.data.unconvertedCurrencies.length > 0 ? (
              <Alert variant="error" className="mt-4">
                {t('incomplete', { currencies: summary.data.unconvertedCurrencies.join(', ') })}{' '}
                <Link
                  href={`/o/${organization.id}/settings/currencies`}
                  className="font-medium underline"
                >
                  {t('addRate')}
                </Link>
              </Alert>
            ) : null}
            {summary.data.byCurrency.length > 1 ? (
              <ul
                className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3"
                aria-label={t('byCurrency')}
              >
                {summary.data.byCurrency.map((row) => (
                  <li
                    key={row.currency}
                    className="rounded-lg border bg-muted/40 px-3 py-2 text-sm"
                    data-testid={`treasury-${row.currency}`}
                  >
                    <p className="font-medium tabular-nums">
                      {formatAmount(row.amount, row.currency, locale)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {row.currency === summary.data.baseCurrency
                        ? t('baseCurrencyRow')
                        : row.converted !== null && row.rate !== null
                          ? t('convertedRow', {
                              amount: formatAmount(
                                row.converted,
                                summary.data.baseCurrency,
                                locale,
                              ),
                              rate: formatRate(row.rate, locale),
                              currency: row.currency,
                              base: summary.data.baseCurrency,
                            })
                          : t('notConverted')}
                    </p>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}
        {summary.status === 'loading' ? (
          <p className="mt-2 text-sm" role="status">
            {t('loading')}
          </p>
        ) : null}
      </Card>

      <Card className="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 p-6 pb-4">
          <div>
            <h2 className="text-lg font-semibold">{t('title')}</h2>
            <p className="text-sm text-muted-foreground">{t('subtitle')}</p>
          </div>
          {canWrite ? (
            <Button
              onClick={() => {
                setEditing('new');
              }}
            >
              <Plus aria-hidden="true" />
              {t('new')}
            </Button>
          ) : null}
        </div>
        {accounts.status === 'loading' ? (
          <p className="px-6 pb-6" role="status">
            {t('loading')}
          </p>
        ) : null}
        {accounts.status === 'error' ? (
          <Alert variant="error" className="mx-6 mb-6">
            {errorMessage(accounts.error)}
          </Alert>
        ) : null}
        {accounts.status === 'success' && accounts.data.length === 0 ? (
          <div className="px-6 pb-6">
            <EmptyState icon={Landmark} title={t('emptyTitle')} description={t('emptyDescription')}>
              {canWrite ? (
                <Button
                  onClick={() => {
                    setEditing('new');
                  }}
                >
                  {t('new')}
                </Button>
              ) : null}
            </EmptyState>
          </div>
        ) : null}
        {accounts.status === 'success' && accounts.data.length > 0 ? (
          <TableScroll label={t('title')}>
            <table className="w-full text-sm">
              <caption className="sr-only">{t('title')}</caption>
              <thead className="border-y bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th scope="col" className="px-6 py-2 text-start font-medium">
                    {t('name')}
                  </th>
                  <th scope="col" className="hidden px-6 py-2 text-start font-medium sm:table-cell">
                    {t('type')}
                  </th>
                  <th scope="col" className="px-6 py-2 text-end font-medium">
                    {t('balance')}
                  </th>
                  <th scope="col" className="hidden px-6 py-2 text-start font-medium md:table-cell">
                    {t('status')}
                  </th>
                  {canWrite ? (
                    <th scope="col" className="px-6 py-2">
                      <span className="sr-only">{t('actions')}</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y">
                {accounts.data.map((account) => (
                  <tr
                    key={account.id}
                    className={cn(!account.isActive && 'text-muted-foreground')}
                    data-testid={`account-${account.name}`}
                  >
                    <td className="px-6 py-3">
                      <Link
                        href={`/o/${organization.id}/transactions?accountId=${account.id}`}
                        className="font-medium hover:underline"
                        title={t('viewTransactions', { name: account.name })}
                      >
                        <bdi>{account.name}</bdi>
                      </Link>
                      {account.institution ? (
                        <div className="text-xs text-muted-foreground">
                          <bdi>{account.institution}</bdi>
                        </div>
                      ) : null}
                    </td>
                    <td className="hidden px-6 py-3 sm:table-cell">{tTypes(account.type)}</td>
                    <td className="whitespace-nowrap px-6 py-3 text-end font-medium tabular-nums">
                      {formatAmount(account.balance, account.currency, locale)}
                    </td>
                    <td className="hidden px-6 py-3 md:table-cell">
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-xs font-medium',
                          account.isActive
                            ? 'bg-success-soft text-success'
                            : 'bg-muted text-muted-foreground',
                        )}
                      >
                        {account.isActive ? t('active') : t('inactive')}
                      </span>
                    </td>
                    {canWrite ? (
                      <td className="px-6 py-3 text-end">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={t('editLabel', { name: account.name })}
                          onClick={() => {
                            setEditing(account);
                          }}
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        ) : null}
      </Card>
      <p className="text-xs text-muted-foreground">{t('forecastNote')}</p>

      <AccountFormDialog
        organizationId={organization.id}
        account={editing === 'new' || editing === null ? undefined : editing}
        defaultCurrency={organization.baseCurrency}
        open={editing !== null}
        onClose={() => {
          setEditing(null);
        }}
        onSaved={reload}
      />
    </div>
  );
}
