'use client';

import { type CounterpartyDto, type CounterpartyKind, Permission } from '@financepilot/contracts';
import { Archive, ArchiveRestore, Pencil, Plus, Search, Users } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { ExportMenu } from '@/components/export-menu';
import { useCan, useOrganization } from '@/components/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { TableScroll } from '@/components/ui/table-scroll';
import { Link } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { formatAmount } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';
import { cn } from '@/lib/utils';
import { CounterpartyFormDialog } from './counterparty-form-dialog';

/** Clients (CUSTOMER) ou fournisseurs (SUPPLIER), avec facturé, payé et restant dû par devise. */
export function CounterpartiesPanel({ kind }: { kind: CounterpartyKind }) {
  const t = useTranslations('counterparties');
  const tKind = useTranslations(`counterparties.${kind}`);
  const locale = useLocale();
  const errorMessage = useApiErrorMessage();
  const organization = useOrganization();
  const canWrite = useCan(Permission.COUNTERPARTIES_WRITE);
  const [showArchived, setShowArchived] = useState(false);
  const [search, setSearch] = useState('');
  const [list, reload] = useResource<CounterpartyDto[]>(
    `/orgs/${organization.id}/counterparties?kind=${kind}&includeArchived=${String(showArchived)}`,
  );
  const [editing, setEditing] = useState<CounterpartyDto | 'new' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const documentsPath = kind === 'CUSTOMER' ? 'revenues' : 'expenses';

  const toggleArchive = async (party: CounterpartyDto) => {
    setError(null);
    try {
      await apiFetch(`/orgs/${organization.id}/counterparties/${party.id}`, {
        method: 'PATCH',
        body: { archived: !party.archived },
      });
      reload();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const needle = search.trim().toLocaleLowerCase();
  const rows =
    list.status === 'success'
      ? list.data.filter(
          (party) =>
            !needle ||
            [party.name, party.contactName, party.email, party.taxId].some((value) =>
              value?.toLocaleLowerCase().includes(needle),
            ),
        )
      : [];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-3xl text-sm text-muted-foreground">{tKind('intro')}</p>
        <div className="flex flex-wrap gap-2">
          <ExportMenu
            dataset="counterparties"
            params={new URLSearchParams({ kind, includeArchived: String(showArchived) })}
          />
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

      <Card className="flex flex-wrap items-center gap-3 p-4">
        <label className="relative min-w-60 flex-1">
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
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-4 accent-[var(--primary)]"
            checked={showArchived}
            onChange={(event) => {
              setShowArchived(event.target.checked);
            }}
          />
          {t('showArchived')}
        </label>
      </Card>

      {error ? <Alert variant="error">{error}</Alert> : null}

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
        {list.status === 'success' && rows.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Users}
              title={needle ? t('noResultTitle') : tKind('emptyTitle')}
              description={needle ? t('noResultDescription') : tKind('emptyDescription')}
            />
          </div>
        ) : null}
        {rows.length > 0 ? (
          <TableScroll label={tKind('tableLabel')}>
            <table className="w-full text-sm">
              <caption className="sr-only">{tKind('tableLabel')}</caption>
              <thead className="border-b bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2 text-start font-medium">
                    {t('name')}
                  </th>
                  <th scope="col" className="hidden px-4 py-2 text-end font-medium md:table-cell">
                    {tKind('billed')}
                  </th>
                  <th scope="col" className="px-4 py-2 text-end font-medium">
                    {t('remaining')}
                  </th>
                  <th scope="col" className="hidden px-4 py-2 text-start font-medium sm:table-cell">
                    {t('documents')}
                  </th>
                  {canWrite ? (
                    <th scope="col" className="px-4 py-2">
                      <span className="sr-only">{t('actions')}</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((party) => (
                  <tr
                    key={party.id}
                    className={cn(party.archived && 'text-muted-foreground')}
                    data-testid={`counterparty-${party.name}`}
                  >
                    <td className="px-4 py-3">
                      <Link
                        href={`/o/${organization.id}/${documentsPath}?counterpartyId=${party.id}`}
                        className="font-medium hover:underline"
                        title={tKind('viewDocuments', { name: party.name })}
                      >
                        <bdi>{party.name}</bdi>
                      </Link>
                      <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted-foreground">
                        {party.contactName ? <bdi>{party.contactName}</bdi> : null}
                        {party.email ? <span dir="ltr">{party.email}</span> : null}
                        {party.archived ? <span>{t('archived')}</span> : null}
                      </div>
                    </td>
                    <td className="hidden px-4 py-3 text-end tabular-nums md:table-cell">
                      {party.stats.amounts.length === 0
                        ? '—'
                        : party.stats.amounts.map((row) => (
                            <div key={row.currency}>
                              {formatAmount(row.billed, row.currency, locale)}
                            </div>
                          ))}
                    </td>
                    <td className="px-4 py-3 text-end font-medium tabular-nums">
                      {party.stats.amounts.length === 0
                        ? '—'
                        : party.stats.amounts.map((row) => (
                            <div key={row.currency}>
                              {formatAmount(row.remaining, row.currency, locale)}
                            </div>
                          ))}
                    </td>
                    <td className="hidden px-4 py-3 sm:table-cell">
                      {t('documentCount', { count: party.stats.documentCount })}
                      {party.stats.overdueCount > 0 ? (
                        <span className="ms-2 rounded-full bg-danger-soft px-2 py-0.5 text-xs font-medium text-danger">
                          {t('overdueCount', { count: party.stats.overdueCount })}
                        </span>
                      ) : null}
                    </td>
                    {canWrite ? (
                      <td className="whitespace-nowrap px-4 py-3 text-end">
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={t('editLabel', { name: party.name })}
                          onClick={() => {
                            setEditing(party);
                          }}
                        >
                          <Pencil aria-hidden="true" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={
                            party.archived
                              ? t('restoreLabel', { name: party.name })
                              : t('archiveLabel', { name: party.name })
                          }
                          onClick={() => void toggleArchive(party)}
                        >
                          {party.archived ? (
                            <ArchiveRestore aria-hidden="true" />
                          ) : (
                            <Archive aria-hidden="true" />
                          )}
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
      <p className="text-xs text-muted-foreground">{t('statsNote')}</p>

      <CounterpartyFormDialog
        organizationId={organization.id}
        kind={kind}
        counterparty={editing === 'new' || editing === null ? undefined : editing}
        open={editing !== null}
        onClose={() => {
          setEditing(null);
        }}
        onSaved={reload}
      />
    </div>
  );
}
