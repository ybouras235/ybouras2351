'use client';

import {
  type CategoryDto,
  type CounterpartyDto,
  DOCUMENT_STATUSES,
  type DocumentDto,
  type DocumentKind,
  type DocumentListDto,
  type FinancialAccountDto,
  Permission,
} from '@financepilot/contracts';
import { ArrowDown, ArrowUp, ArrowUpDown, FileText, Plus, Search } from 'lucide-react';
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
import { usePathname, useRouter } from '@/i18n/navigation';
import { formatAmount } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';
import { cn } from '@/lib/utils';
import { DocumentDetailsDialog } from './document-details-dialog';
import { DocumentFormDialog } from './document-form-dialog';
import { DocumentStatusBadge } from './document-status-badge';

const FILTER_KEYS = ['q', 'status', 'counterpartyId', 'dateFrom', 'dateTo'] as const;
const PAGE_SIZE = 25;
type SortField = 'issueDate' | 'dueDate' | 'total';

/**
 * Factures émises (revenus) ou factures fournisseurs (dépenses). Filtres, tri et page dans l'URL,
 * comme pour les transactions.
 */
export function DocumentsPanel({ kind }: { kind: DocumentKind }) {
  const t = useTranslations('documents');
  const tKind = useTranslations(`documents.${kind}`);
  const tStatuses = useTranslations('documentStatuses');
  const locale = useLocale();
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const organization = useOrganization();
  const canWrite = useCan(Permission.DOCUMENTS_WRITE);
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const base = `/orgs/${organization.id}`;
  const partyKind = kind === 'INVOICE' ? 'CUSTOMER' : 'SUPPLIER';

  const params = new URLSearchParams(searchParams.toString());
  const sort = params.get('sort') ?? 'issueDate:desc';
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const query = new URLSearchParams({
    kind,
    sort,
    page: String(page),
    pageSize: String(PAGE_SIZE),
  });
  for (const key of FILTER_KEYS) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }

  const [list, reloadList] = useResource<DocumentListDto>(`${base}/documents?${query.toString()}`);
  const [parties] = useResource<CounterpartyDto[]>(
    `${base}/counterparties?kind=${partyKind}&includeArchived=true`,
  );
  const [categories] = useResource<CategoryDto[]>(`${base}/categories`);
  const [accounts, reloadAccounts] = useResource<FinancialAccountDto[]>(`${base}/accounts`);
  const [editing, setEditing] = useState<DocumentDto | 'new' | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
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

  const sortButton = (field: SortField, label: string) => {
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
  const ariaSort = (field: SortField) => {
    const [currentField, order] = sort.split(':');
    return currentField === field ? (order === 'asc' ? 'ascending' : 'descending') : undefined;
  };
  const date = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), { dateStyle: 'medium' });

  const partyList = parties.status === 'success' ? parties.data : [];
  const hasFilters = FILTER_KEYS.some((key) => params.get(key));
  const totalPages =
    list.status === 'success' ? Math.max(1, Math.ceil(list.data.meta.total / PAGE_SIZE)) : 1;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-3xl text-sm text-muted-foreground">{tKind('intro')}</p>
        <div className="flex flex-wrap gap-2">
          <ExportMenu dataset="documents" params={query} />
          {canWrite ? (
            <Button
              onClick={() => {
                setEditing('new');
              }}
            >
              <Plus aria-hidden="true" />
              {tKind('new')}
            </Button>
          ) : null}
        </div>
      </div>

      <Card className="p-4">
        <form
          role="search"
          aria-label={t('filters')}
          className="grid grid-cols-2 gap-3 lg:grid-cols-3 2xl:grid-cols-[2fr_repeat(4,minmax(9rem,1fr))]"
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
              placeholder={tKind('searchPlaceholder')}
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
              }}
            />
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
              {DOCUMENT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {tStatuses(status)}
                </option>
              ))}
            </Select>
          </label>
          <label>
            <span className="sr-only">{tKind('counterparty')}</span>
            <Select
              value={params.get('counterpartyId') ?? ''}
              onChange={(event) => {
                update({ counterpartyId: event.target.value });
              }}
            >
              <option value="">{tKind('allCounterparties')}</option>
              {partyList.map((party) => (
                <option key={party.id} value={party.id}>
                  {party.name}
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
              data-testid={`document-totals-${total.currency}`}
            >
              <p className="text-xs text-muted-foreground">
                {t('totalsHint', { currency: total.currency })}
              </p>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 tabular-nums">
                <span>
                  {tKind('billed')}{' '}
                  <strong>{formatAmount(total.billed, total.currency, locale)}</strong>
                </span>
                <span>
                  {tKind('paidLabel')}{' '}
                  <strong className="text-success">
                    {formatAmount(total.paid, total.currency, locale)}
                  </strong>
                </span>
                <span>
                  {t('remaining')}{' '}
                  <strong>{formatAmount(total.remaining, total.currency, locale)}</strong>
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
              icon={FileText}
              title={hasFilters ? t('noResultTitle') : tKind('emptyTitle')}
              description={hasFilters ? t('noResultDescription') : tKind('emptyDescription')}
            />
          </div>
        ) : null}
        {list.status === 'success' && list.data.meta.total > 0 ? (
          <>
            <TableScroll label={tKind('tableLabel')}>
              <table className="w-full text-sm">
                <caption className="sr-only">{tKind('tableLabel')}</caption>
                <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-2 text-start font-medium uppercase">
                      {tKind('document')}
                    </th>
                    <th
                      scope="col"
                      aria-sort={ariaSort('issueDate')}
                      className="hidden px-4 py-2 text-start font-medium md:table-cell"
                    >
                      {sortButton('issueDate', t('issueDate'))}
                    </th>
                    <th
                      scope="col"
                      aria-sort={ariaSort('dueDate')}
                      className="hidden px-4 py-2 text-start font-medium sm:table-cell"
                    >
                      {sortButton('dueDate', t('dueDate'))}
                    </th>
                    <th
                      scope="col"
                      aria-sort={ariaSort('total')}
                      className="px-4 py-2 text-end font-medium"
                    >
                      {sortButton('total', t('total'))}
                    </th>
                    <th
                      scope="col"
                      className="hidden px-4 py-2 text-end font-medium uppercase lg:table-cell"
                    >
                      {t('remaining')}
                    </th>
                    <th scope="col" className="px-4 py-2 text-start font-medium uppercase">
                      {t('status')}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {list.data.data.map((document) => (
                    <tr
                      key={document.id}
                      className={cn(
                        'hover:bg-muted/40',
                        document.status === 'CANCELLED' && 'text-muted-foreground',
                      )}
                      data-testid={`document-${document.reference ?? document.id}`}
                    >
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          className="text-start font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          onClick={() => {
                            setSelected(document.id);
                          }}
                        >
                          <bdi>{document.counterparty?.name ?? tKind('noCounterparty')}</bdi>
                        </button>
                        <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                          {document.reference ? <span>{document.reference}</span> : null}
                          {document.description ? <bdi>{document.description}</bdi> : null}
                        </div>
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 tabular-nums md:table-cell">
                        {date(document.issueDate)}
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 tabular-nums sm:table-cell">
                        {date(document.dueDate)}
                        {document.status === 'OVERDUE' ? (
                          <div className="text-xs text-danger">
                            {t('overdueDays', { days: document.overdueDays })}
                          </div>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-end font-medium tabular-nums">
                        {formatAmount(document.total, document.currency, locale)}
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-end tabular-nums lg:table-cell">
                        {document.lifecycle === 'ISSUED'
                          ? formatAmount(document.remaining, document.currency, locale)
                          : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <DocumentStatusBadge status={document.status} />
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
      <p className="text-xs text-muted-foreground">{t('vatNote')}</p>

      <DocumentFormDialog
        organizationId={organization.id}
        kind={kind}
        counterparties={partyList}
        categories={categories.status === 'success' ? categories.data : []}
        defaultCurrency={organization.baseCurrency}
        document={editing === 'new' || editing === null ? undefined : editing}
        open={editing !== null}
        onClose={() => {
          setEditing(null);
        }}
        onSaved={(saved) => {
          reload();
          // Une création ouvre le détail : émettre ou encaisser se fait de là.
          if (editing === 'new') setSelected(saved.id);
        }}
      />
      <DocumentDetailsDialog
        organizationId={organization.id}
        documentId={editing === null ? selected : null}
        accounts={accounts.status === 'success' ? accounts.data : []}
        onClose={() => {
          setSelected(null);
        }}
        onChanged={reload}
        onEdit={(document) => {
          setEditing(document);
        }}
      />
    </div>
  );
}
