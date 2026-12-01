'use client';

import {
  type CategoryDto,
  type CounterpartyDto,
  type FinancialAccountDto,
  Permission,
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES,
  type TransactionDto,
  type TransactionListDto,
} from '@financepilot/contracts';
import {
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  ArrowUpDown,
  Plus,
  Search,
  Upload,
} from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ExportMenu } from '@/components/export-menu';
import { useCan, useOrganization } from '@/components/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { TableScroll } from '@/components/ui/table-scroll';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { formatAmount } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';
import { cn } from '@/lib/utils';
import { AmountCell } from './amount-cell';
import { StatusBadge } from './status-badge';
import { TransactionDetailsDialog } from './transaction-details-dialog';
import { TransactionFormDialog } from './transaction-form-dialog';
import { TransferFormDialog } from './transfer-form-dialog';

const FILTER_KEYS = [
  'q',
  'accountId',
  'type',
  'status',
  'dateFrom',
  'dateTo',
  'importBatchId',
] as const;
const PAGE_SIZE = 25;

/**
 * Liste des transactions. Les filtres, le tri et la page sont portés par l'URL : une vue filtrée
 * se partage, se met en favori et fonctionne avec le bouton « Précédent ».
 */
export function TransactionsPanel() {
  const t = useTranslations('transactions');
  const tTypes = useTranslations('transactionTypes');
  const tStatuses = useTranslations('transactionStatuses');
  const locale = useLocale();
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const organization = useOrganization();
  const canWrite = useCan(Permission.TRANSACTIONS_WRITE);
  const canImport = useCan(Permission.IMPORTS_RUN);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const base = `/orgs/${organization.id}`;

  const params = new URLSearchParams(searchParams.toString());
  const sort = params.get('sort') ?? 'date:desc';
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const query = new URLSearchParams({ sort, page: String(page), pageSize: String(PAGE_SIZE) });
  for (const key of FILTER_KEYS) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }

  const [list, reloadList] = useResource<TransactionListDto>(
    `${base}/transactions?${query.toString()}`,
  );
  const [accounts, reloadAccounts] = useResource<FinancialAccountDto[]>(`${base}/accounts`);
  const [categories] = useResource<CategoryDto[]>(`${base}/categories`);
  const [counterparties] = useResource<CounterpartyDto[]>(`${base}/counterparties`);
  const [creating, setCreating] = useState<'transaction' | 'transfer' | null>(null);
  const [editing, setEditing] = useState<TransactionDto | null>(null);
  const [selected, setSelected] = useState<TransactionDto | null>(null);
  const [search, setSearch] = useState(params.get('q') ?? '');

  const update = (changes: Record<string, string | null>, resetPage = true) => {
    const next = new URLSearchParams(searchParams.toString());
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (resetPage) next.delete('page');
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  // Recherche : l'URL suit la saisie après une courte pause.
  const currentQ = params.get('q') ?? '';
  useEffect(() => {
    if (search === currentQ) return;
    const timer = setTimeout(() => {
      update({ q: search.trim() || null });
    }, 300);
    return () => {
      clearTimeout(timer);
    };
  });

  const reload = () => {
    reloadList();
    reloadAccounts();
  };

  const sortButton = (field: 'date' | 'amount', label: string) => {
    const [currentField, order] = sort.split(':');
    const active = currentField === field;
    const Icon = !active ? ArrowUpDown : order === 'asc' ? ArrowUp : ArrowDown;
    return (
      <button
        type="button"
        className="inline-flex items-center gap-1 uppercase hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => {
          update({ sort: `${field}:${active && order === 'desc' ? 'asc' : 'desc'}` });
        }}
      >
        {label}
        <Icon aria-hidden="true" className="size-3.5" />
      </button>
    );
  };
  const ariaSort = (field: 'date' | 'amount') => {
    const [currentField, order] = sort.split(':');
    return currentField === field ? (order === 'asc' ? 'ascending' : 'descending') : undefined;
  };

  const accountList = accounts.status === 'success' ? accounts.data : [];
  const categoryList = categories.status === 'success' ? categories.data : [];
  const hasFilters = FILTER_KEYS.some((key) => params.get(key));
  const totalPages =
    list.status === 'success' ? Math.max(1, Math.ceil(list.data.meta.total / PAGE_SIZE)) : 1;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">{t('intro')}</p>
        <div className="flex flex-wrap gap-2">
          <ExportMenu dataset="transactions" params={query} />
          {canImport ? (
            <Link
              href={`/o/${organization.id}/transactions/import`}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border bg-surface px-3 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Upload aria-hidden="true" className="size-4" />
              {t('import')}
            </Link>
          ) : null}
          {canWrite ? (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  setCreating('transfer');
                }}
                disabled={accountList.filter((a) => a.isActive).length < 2}
              >
                <ArrowLeftRight aria-hidden="true" />
                {t('newTransfer')}
              </Button>
              <Button
                onClick={() => {
                  setCreating('transaction');
                }}
                disabled={accountList.length === 0}
              >
                <Plus aria-hidden="true" />
                {t('new')}
              </Button>
            </>
          ) : null}
        </div>
      </div>

      <Card className="p-4">
        <form
          role="search"
          aria-label={t('filters')}
          className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-[2fr_repeat(5,minmax(9rem,1fr))]"
          onSubmit={(event) => {
            event.preventDefault();
          }}
        >
          <label className="relative col-span-2 lg:col-span-3 2xl:col-span-1">
            <span className="sr-only">{t('search')}</span>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              className="ps-9"
              placeholder={t('searchPlaceholder')}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
              }}
            />
          </label>
          <label>
            <span className="sr-only">{t('account')}</span>
            <Select
              value={params.get('accountId') ?? ''}
              onChange={(event) => {
                update({ accountId: event.target.value });
              }}
            >
              <option value="">{t('allAccounts')}</option>
              {accountList.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </Select>
          </label>
          <label>
            <span className="sr-only">{t('type')}</span>
            <Select
              value={params.get('type') ?? ''}
              onChange={(event) => {
                update({ type: event.target.value });
              }}
            >
              <option value="">{t('allTypes')}</option>
              {TRANSACTION_TYPES.map((type) => (
                <option key={type} value={type}>
                  {tTypes(type)}
                </option>
              ))}
            </Select>
          </label>
          <label>
            <span className="sr-only">{t('status')}</span>
            <Select
              value={params.get('status') ?? ''}
              onChange={(event) => {
                update({ status: event.target.value });
              }}
            >
              <option value="">{t('allStatuses')}</option>
              {TRANSACTION_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {tStatuses(status)}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col">
            <span className="sr-only">{t('dateFrom')}</span>
            <Input
              type="date"
              aria-label={t('dateFrom')}
              value={params.get('dateFrom') ?? ''}
              onChange={(event) => {
                update({ dateFrom: event.target.value });
              }}
            />
          </label>
          <label className="flex flex-col">
            <span className="sr-only">{t('dateTo')}</span>
            <Input
              type="date"
              aria-label={t('dateTo')}
              value={params.get('dateTo') ?? ''}
              onChange={(event) => {
                update({ dateTo: event.target.value });
              }}
            />
          </label>
        </form>
        {params.get('importBatchId') ? (
          <p className="mt-2 text-sm text-muted-foreground" data-testid="import-filter">
            {t('importFilter')}
          </p>
        ) : null}
        {hasFilters ? (
          <Button
            variant="ghost"
            size="sm"
            className="mt-2"
            onClick={() => {
              setSearch('');
              update(Object.fromEntries(FILTER_KEYS.map((key) => [key, null])));
            }}
          >
            {t('clearFilters')}
          </Button>
        ) : null}
      </Card>

      {list.status === 'success' && list.data.totals.length > 0 ? (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label={t('totals')}>
          {list.data.totals.map((total) => (
            <li
              key={total.currency}
              className="rounded-xl border bg-surface px-4 py-3 text-sm"
              data-testid={`totals-${total.currency}`}
            >
              <p className="text-xs text-muted-foreground">
                {t('totalsHint', { currency: total.currency })}
              </p>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                <span>
                  {t('in')}{' '}
                  <strong className="text-success">
                    + {formatAmount(total.in, total.currency, locale)}
                  </strong>
                </span>
                <span>
                  {t('out')} <strong>− {formatAmount(total.out, total.currency, locale)}</strong>
                </span>
                <span>
                  {t('net')} <strong>{formatAmount(total.net, total.currency, locale)}</strong>
                </span>
              </div>
            </li>
          ))}
        </ul>
      ) : null}

      <Card className="p-0">
        {list.status === 'loading' ? (
          <p className="p-6" role="status">
            {t('loading')}
          </p>
        ) : null}
        {list.status === 'error' ? (
          <Alert variant="error" className="m-6">
            {errorMessage(list.error)}
          </Alert>
        ) : null}
        {list.status === 'success' && list.data.meta.total === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={ArrowLeftRight}
              title={hasFilters ? t('noResultTitle') : t('emptyTitle')}
              description={
                hasFilters
                  ? t('noResultDescription')
                  : accountList.length === 0
                    ? t('emptyNoAccount')
                    : t('emptyDescription')
              }
            />
          </div>
        ) : null}
        {list.status === 'success' && list.data.meta.total > 0 ? (
          <>
            <TableScroll label={t('tableLabel')}>
              <table className="w-full text-sm">
                <caption className="sr-only">{t('tableLabel')}</caption>
                <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th
                      scope="col"
                      aria-sort={ariaSort('date')}
                      className="px-4 py-2 text-start font-medium"
                    >
                      {sortButton('date', t('date'))}
                    </th>
                    <th scope="col" className="px-4 py-2 text-start font-medium uppercase">
                      {t('description')}
                    </th>
                    <th
                      scope="col"
                      className="hidden px-4 py-2 text-start font-medium uppercase md:table-cell"
                    >
                      {t('account')}
                    </th>
                    <th
                      scope="col"
                      aria-sort={ariaSort('amount')}
                      className="px-4 py-2 text-end font-medium"
                    >
                      {sortButton('amount', t('amount'))}
                    </th>
                    <th
                      scope="col"
                      className="hidden px-4 py-2 text-start font-medium uppercase sm:table-cell"
                    >
                      {t('status')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {list.data.data.map((transaction) => (
                    <tr
                      key={transaction.id}
                      className={cn(
                        'hover:bg-muted/40',
                        transaction.status === 'VOIDED' && 'text-muted-foreground',
                      )}
                      data-testid={`transaction-${transaction.description}`}
                    >
                      <td className="whitespace-nowrap px-4 py-3 tabular-nums">
                        {format.dateTime(new Date(`${transaction.date}T12:00:00Z`), {
                          dateStyle: 'medium',
                        })}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          className="text-start font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          onClick={() => {
                            setSelected(transaction);
                          }}
                        >
                          <bdi>{transaction.description}</bdi>
                        </button>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                          <span>{tTypes(transaction.type)}</span>
                          {transaction.category ? (
                            <span className="inline-flex items-center gap-1">
                              <span
                                aria-hidden="true"
                                className="size-2 rounded-full"
                                style={{ backgroundColor: transaction.category.color }}
                              />
                              {transaction.category.name}
                            </span>
                          ) : null}
                          {transaction.externalRef ? <span>{transaction.externalRef}</span> : null}
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 md:table-cell">
                        {transaction.type === 'TRANSFER' && transaction.counterpartAccount
                          ? transaction.direction === 'OUT'
                            ? `${transaction.account.name} → ${transaction.counterpartAccount.name}`
                            : `${transaction.counterpartAccount.name} → ${transaction.account.name}`
                          : transaction.account.name}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <AmountCell transaction={transaction} locale={locale} />
                      </td>
                      <td className="hidden px-4 py-3 sm:table-cell">
                        <StatusBadge status={transaction.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
            <nav
              aria-label={t('pagination')}
              className="flex items-center justify-between gap-2 border-t px-4 py-3 text-sm"
            >
              <span className="text-muted-foreground">
                {t('pageOf', { page, pages: totalPages, total: list.data.meta.total })}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => {
                    update({ page: String(page - 1) }, false);
                  }}
                >
                  {t('previous')}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => {
                    update({ page: String(page + 1) }, false);
                  }}
                >
                  {t('next')}
                </Button>
              </div>
            </nav>
          </>
        ) : null}
      </Card>

      <TransactionFormDialog
        organizationId={organization.id}
        accounts={accountList}
        categories={categoryList}
        counterparties={counterparties.status === 'success' ? counterparties.data : []}
        transaction={editing ?? undefined}
        open={creating === 'transaction' || editing !== null}
        onClose={() => {
          setCreating(null);
          setEditing(null);
        }}
        onSaved={reload}
      />
      <TransferFormDialog
        organizationId={organization.id}
        accounts={accountList}
        open={creating === 'transfer'}
        onClose={() => {
          setCreating(null);
        }}
        onSaved={reload}
      />
      <TransactionDetailsDialog
        organizationId={organization.id}
        transaction={selected}
        onClose={() => {
          setSelected(null);
        }}
        onChanged={reload}
        onEdit={(transaction) => {
          setSelected(null);
          setEditing(transaction);
        }}
      />
    </div>
  );
}
