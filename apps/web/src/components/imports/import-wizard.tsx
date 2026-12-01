'use client';

import {
  type FinancialAccountDto,
  IMPORT_DATE_FORMATS,
  IMPORT_ROW_FILTERS,
  type ImportAmountMode,
  type ImportBatchDto,
  type ImportColumns,
  type ImportDateFormat,
  type ImportRowFilter,
  type ImportRowListDto,
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
  Permission,
} from '@financepilot/contracts';
import { Check, FileSpreadsheet, Upload } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { type ReactNode, useId, useState } from 'react';
import { useCan, useOrganization } from '@/components/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { Select } from '@/components/ui/input';
import { TableScroll } from '@/components/ui/table-scroll';
import { Link, usePathname, useRouter } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { formatAmount } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';
import { cn } from '@/lib/utils';

const STEPS = ['file', 'columns', 'review', 'report'] as const;
/** Clés de traduction des formats de date (sans point : le point sépare les niveaux de clés). */
const DATE_FORMAT_KEYS: Record<ImportDateFormat, string> = {
  'DD/MM/YYYY': 'dmySlash',
  'MM/DD/YYYY': 'mdySlash',
  'YYYY-MM-DD': 'iso',
  'DD-MM-YYYY': 'dmyDash',
  'DD.MM.YYYY': 'dmyDot',
};
type Step = (typeof STEPS)[number];

/**
 * Assistant d'import en 4 écrans couvrant les 8 étapes du CDC (§4.13) : fichier ; détection et
 * association des colonnes ; prévisualisation, validation et doublons ; confirmation et rapport.
 * L'identifiant de l'import est dans l'URL : l'assistant reprend où l'on s'était arrêté.
 */
export function ImportWizard() {
  const t = useTranslations('imports');
  const organization = useOrganization();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const importId = searchParams.get('id');
  const [editMapping, setEditMapping] = useState(false);
  const [batch, reload] = useResource<ImportBatchDto>(
    importId ? `/orgs/${organization.id}/imports/${importId}` : null,
  );
  const errorMessage = useApiErrorMessage();

  const open = (id: string | null) => {
    setEditMapping(false);
    router.replace(id ? `${pathname}?id=${id}` : pathname, { scroll: false });
  };

  const current: ImportBatchDto | null = importId && batch.status === 'success' ? batch.data : null;
  const step: Step = !current
    ? 'file'
    : current.status === 'COMPLETED'
      ? 'report'
      : current.status === 'PREVIEWED' && !editMapping
        ? 'review'
        : 'columns';

  return (
    <div className="flex flex-col gap-6">
      <ol className="flex flex-wrap gap-2 text-sm" aria-label={t('steps')}>
        {STEPS.map((key, index) => {
          const active = key === step;
          const done = STEPS.indexOf(step) > index;
          return (
            <li
              key={key}
              aria-current={active ? 'step' : undefined}
              className={cn(
                'flex items-center gap-2 rounded-full border px-3 py-1',
                active && 'border-primary bg-accent font-medium text-accent-foreground',
                done && 'text-muted-foreground',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex size-5 items-center justify-center rounded-full border text-xs',
                  (active || done) && 'border-primary',
                )}
              >
                {done ? <Check className="size-3" /> : index + 1}
              </span>
              {t(`step.${key}`)}
            </li>
          );
        })}
      </ol>

      {importId && batch.status === 'loading' ? <p role="status">{t('loading')}</p> : null}
      {importId && batch.status === 'error' ? (
        <Alert variant="error">
          {errorMessage(batch.error)}{' '}
          <button
            type="button"
            className="underline"
            onClick={() => {
              open(null);
            }}
          >
            {t('startOver')}
          </button>
        </Alert>
      ) : null}

      {step === 'file' && !importId ? (
        <FileStep
          onUploaded={(b) => {
            open(b.id);
          }}
          onOpen={open}
        />
      ) : null}
      {step === 'columns' && current ? (
        <ColumnsStep
          batch={current}
          onMapped={() => {
            setEditMapping(false);
            reload();
          }}
          onCancel={() => {
            open(null);
          }}
        />
      ) : null}
      {step === 'review' && current ? (
        <ReviewStep
          batch={current}
          onChanged={reload}
          onEditMapping={() => {
            setEditMapping(true);
          }}
          onCancel={() => {
            open(null);
          }}
        />
      ) : null}
      {step === 'report' && current ? (
        <ReportStep
          batch={current}
          onNew={() => {
            open(null);
          }}
        />
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 1. Fichier
// ---------------------------------------------------------------------------

function FileStep({
  onUploaded,
  onOpen,
}: {
  onUploaded: (batch: ImportBatchDto) => void;
  onOpen: (id: string) => void;
}) {
  const t = useTranslations('imports');
  const locale = useLocale();
  const format = useFormatter();
  const organization = useOrganization();
  const errorMessage = useApiErrorMessage();
  const inputId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [history] = useResource<ImportBatchDto[]>(`/orgs/${organization.id}/imports`);

  const submit = async () => {
    if (!file) return;
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setError(t('tooLarge'));
      return;
    }
    setBusy(true);
    setError(null);
    const body = new FormData();
    body.append('file', file);
    try {
      onUploaded(
        await apiFetch<ImportBatchDto>(`/orgs/${organization.id}/imports`, {
          method: 'POST',
          body,
        }),
      );
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };
  const template = (fmt: 'csv' | 'xlsx') =>
    `/api/v1/orgs/${organization.id}/imports/template?format=${fmt}&locale=${locale}`;

  return (
    <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
      <Card className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold">{t('fileTitle')}</h2>
        <p className="text-sm text-muted-foreground">
          {t('fileHelp', { rows: MAX_IMPORT_ROWS.toLocaleString(locale), size: 5 })}
        </p>
        {error ? <Alert variant="error">{error}</Alert> : null}
        <label
          htmlFor={inputId}
          className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center text-sm hover:bg-muted/50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
        >
          <FileSpreadsheet aria-hidden="true" className="size-8 text-muted-foreground" />
          <span className="font-medium">{file ? file.name : t('chooseFile')}</span>
          <span className="text-xs text-muted-foreground">{t('formats')}</span>
          <input
            id={inputId}
            type="file"
            accept=".csv,.txt,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="sr-only"
            onChange={(event) => {
              setError(null);
              setFile(event.target.files?.[0] ?? null);
            }}
          />
        </label>
        <div className="flex justify-end">
          <Button disabled={!file || busy} onClick={() => void submit()}>
            <Upload aria-hidden="true" />
            {busy ? t('reading') : t('upload')}
          </Button>
        </div>
      </Card>

      <div className="flex flex-col gap-4">
        <Card className="flex flex-col gap-2">
          <h2 className="text-base font-semibold">{t('templateTitle')}</h2>
          <p className="text-sm text-muted-foreground">{t('templateHelp')}</p>
          <div className="flex gap-3 text-sm">
            <a href={template('csv')} download className="font-medium underline">
              {t('templateCsv')}
            </a>
            <a href={template('xlsx')} download className="font-medium underline">
              {t('templateXlsx')}
            </a>
          </div>
        </Card>
        <Card className="flex flex-col gap-2">
          <h2 className="text-base font-semibold">{t('historyTitle')}</h2>
          {history.status === 'success' && history.data.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('noHistory')}</p>
          ) : null}
          {history.status === 'success' && history.data.length > 0 ? (
            <ul className="divide-y text-sm">
              {history.data.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-2 py-2">
                  <button
                    type="button"
                    className="truncate text-start font-medium hover:underline"
                    onClick={() => {
                      onOpen(item.id);
                    }}
                  >
                    <bdi>{item.fileName}</bdi>
                  </button>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {t(`status.${item.status}`)} ·{' '}
                    {format.dateTime(new Date(item.createdAt), { dateStyle: 'short' })}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </Card>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2-3. Détection et association des colonnes
// ---------------------------------------------------------------------------

const COLUMN_FIELDS = [
  'date',
  'description',
  'amount',
  'debit',
  'credit',
  'reference',
  'category',
  'counterparty',
] as const;

function ColumnsStep({
  batch,
  onMapped,
  onCancel,
}: {
  batch: ImportBatchDto;
  onMapped: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('imports');
  const organization = useOrganization();
  const errorMessage = useApiErrorMessage();
  const id = useId();
  const [accounts] = useResource<FinancialAccountDto[]>(`/orgs/${organization.id}/accounts`);
  const initial = batch.mapping ?? { ...batch.suggestion, accountId: '' };
  const [columns, setColumns] = useState<ImportColumns>(initial.columns);
  const [amountMode, setAmountMode] = useState<ImportAmountMode>(initial.amountMode);
  const [dateFormat, setDateFormat] = useState<ImportDateFormat>(initial.dateFormat);
  const [decimalSeparator, setDecimalSeparator] = useState<',' | '.'>(initial.decimalSeparator);
  const [accountId, setAccountId] = useState(initial.accountId);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const active = accounts.status === 'success' ? accounts.data.filter((a) => a.isActive) : [];
  const selectedAccount = accountId || active[0]?.id || '';

  const visible = COLUMN_FIELDS.filter((field) =>
    amountMode === 'signed' ? field !== 'debit' && field !== 'credit' : field !== 'amount',
  );
  const required = (field: (typeof COLUMN_FIELDS)[number]) =>
    field === 'date' || field === 'description' || (amountMode === 'signed' && field === 'amount');

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/orgs/${organization.id}/imports/${batch.id}/mapping`, {
        method: 'PUT',
        body: {
          accountId: selectedAccount,
          columns: Object.fromEntries(
            COLUMN_FIELDS.map((field) => [
              field,
              visible.includes(field) ? (columns[field] ?? null) : null,
            ]),
          ),
          amountMode,
          dateFormat,
          decimalSeparator,
        },
      });
      onMapped();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const headerLabel = (index: number) => {
    const name = batch.headers[index];
    return name
      ? t('columnNamed', { index: index + 1, name })
      : t('columnNumber', { index: index + 1 });
  };

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-5">
        <div>
          <h2 className="text-lg font-semibold">{t('columnsTitle')}</h2>
          <p className="text-sm text-muted-foreground">
            {t('columnsHelp', { file: batch.fileName, rows: batch.rowCount })}
          </p>
        </div>
        {error ? <Alert variant="error">{error}</Alert> : null}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field id={`${id}-account`} label={t('account')}>
            <Select
              id={`${id}-account`}
              value={selectedAccount}
              onChange={(e) => {
                setAccountId(e.target.value);
              }}
            >
              {active.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} ({account.currency})
                </option>
              ))}
            </Select>
          </Field>
          <Field id={`${id}-mode`} label={t('amountMode')}>
            <Select
              id={`${id}-mode`}
              value={amountMode}
              onChange={(e) => {
                setAmountMode(e.target.value as ImportAmountMode);
              }}
            >
              <option value="signed">{t('modeSigned')}</option>
              <option value="debitCredit">{t('modeDebitCredit')}</option>
            </Select>
          </Field>
          <Field id={`${id}-date`} label={t('dateFormat')}>
            <Select
              id={`${id}-date`}
              value={dateFormat}
              onChange={(e) => {
                setDateFormat(e.target.value as ImportDateFormat);
              }}
            >
              {IMPORT_DATE_FORMATS.map((f) => (
                <option key={f} value={f}>
                  {t(`dateFormats.${DATE_FORMAT_KEYS[f]}` as Parameters<typeof t>[0])}
                </option>
              ))}
            </Select>
          </Field>
          <Field id={`${id}-decimal`} label={t('decimalSeparator')}>
            <Select
              id={`${id}-decimal`}
              value={decimalSeparator}
              onChange={(e) => {
                setDecimalSeparator(e.target.value as ',' | '.');
              }}
            >
              <option value=",">{t('decimalComma')}</option>
              <option value=".">{t('decimalDot')}</option>
            </Select>
          </Field>
        </div>

        <fieldset className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <legend className="mb-2 text-sm font-semibold">{t('association')}</legend>
          {visible.map((field) => (
            <Field
              key={field}
              id={`${id}-${field}`}
              label={`${t(`fields.${field}`)}${required(field) ? ' *' : ''}`}
            >
              <Select
                id={`${id}-${field}`}
                value={columns[field] ?? ''}
                onChange={(e) => {
                  setColumns({
                    ...columns,
                    [field]: e.target.value === '' ? null : Number(e.target.value),
                  });
                }}
              >
                {required(field) ? null : <option value="">{t('ignore')}</option>}
                {batch.headers.map((_, index) => (
                  <option key={index} value={index}>
                    {headerLabel(index)}
                  </option>
                ))}
              </Select>
            </Field>
          ))}
        </fieldset>
        <p className="text-xs text-muted-foreground">{t('signHelp')}</p>
      </Card>

      <Card className="p-0">
        <h2 className="px-6 pt-5 text-base font-semibold">{t('sampleTitle')}</h2>
        <TableScroll label={t('sampleTitle')}>
          <table className="mt-3 w-full text-sm">
            <caption className="sr-only">{t('sampleTitle')}</caption>
            <thead className="border-y bg-muted/50 text-xs text-muted-foreground">
              <tr>
                {batch.headers.map((_, index) => (
                  <th
                    key={index}
                    scope="col"
                    className="whitespace-nowrap px-4 py-2 text-start font-medium"
                  >
                    {headerLabel(index)}
                    {COLUMN_FIELDS.filter((f) => visible.includes(f) && columns[f] === index).map(
                      (f) => (
                        <span
                          key={f}
                          className="ms-1 rounded bg-accent px-1.5 py-0.5 text-accent-foreground"
                        >
                          {t(`fields.${f}`)}
                        </span>
                      ),
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {batch.sample.map((row, r) => (
                <tr key={r}>
                  {batch.headers.map((_, c) => (
                    <td key={c} className="whitespace-nowrap px-4 py-2">
                      <bdi>{row[c] ?? ''}</bdi>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </TableScroll>
      </Card>

      <div className="flex flex-wrap justify-between gap-2">
        <CancelButton batchId={batch.id} onCancelled={onCancel} />
        <Button disabled={busy || !selectedAccount} onClick={() => void submit()}>
          {busy ? t('checking') : t('check')}
        </Button>
      </div>
    </div>
  );
}

function Field({ id, label, children }: { id: string; label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      {children}
    </div>
  );
}

function CancelButton({ batchId, onCancelled }: { batchId: string; onCancelled: () => void }) {
  const t = useTranslations('imports');
  const organization = useOrganization();
  return (
    <ConfirmButton
      variant="ghost"
      title={t('cancelTitle')}
      description={t('cancelDescription')}
      confirmLabel={t('cancelConfirm')}
      onConfirm={() => {
        void apiFetch(`/orgs/${organization.id}/imports/${batchId}`, { method: 'DELETE' }).then(
          onCancelled,
        );
      }}
    >
      {t('cancel')}
    </ConfirmButton>
  );
}

// ---------------------------------------------------------------------------
// 4-7. Prévisualisation, validation, doublons et confirmation
// ---------------------------------------------------------------------------

function ReviewStep({
  batch,
  onChanged,
  onEditMapping,
  onCancel,
}: {
  batch: ImportBatchDto;
  onChanged: () => void;
  onEditMapping: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('imports');
  const locale = useLocale();
  const organization = useOrganization();
  const errorMessage = useApiErrorMessage();
  const [filter, setFilter] = useState<ImportRowFilter>('all');
  const [page, setPage] = useState(1);
  const [rows, reloadRows] = useResource<ImportRowListDto>(
    `/orgs/${organization.id}/imports/${batch.id}/rows?filter=${filter}&page=${String(page)}&pageSize=50`,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const summary = batch.summary ?? {
    valid: 0,
    invalid: 0,
    duplicates: 0,
    toImport: 0,
    imported: 0,
  };
  const currency = batch.account?.currency ?? organization.baseCurrency;
  const tErrors = useTranslations('imports.rowErrors');
  const format = useFormatter();

  const decide = async (rowId: string, decision: 'IMPORT' | 'SKIP') => {
    setError(null);
    try {
      await apiFetch(`/orgs/${organization.id}/imports/${batch.id}/rows/${rowId}`, {
        method: 'PATCH',
        body: { decision },
      });
      reloadRows();
      onChanged();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };
  const commit = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch(`/orgs/${organization.id}/imports/${batch.id}/commit`, { method: 'POST' });
      onChanged();
    } catch (caught) {
      setError(errorMessage(caught));
      setBusy(false);
    }
  };
  const totalPages =
    rows.status === 'success' ? Math.max(1, Math.ceil(rows.data.meta.total / 50)) : 1;

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-4">
        <div>
          <h2 className="text-lg font-semibold">{t('reviewTitle')}</h2>
          <p className="text-sm text-muted-foreground">
            {t('reviewHelp', { file: batch.fileName, account: batch.account?.name ?? '' })}
          </p>
        </div>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label={t('summary')}>
          {(
            [
              ['toImport', summary.toImport, 'text-foreground'],
              ['valid', summary.valid, 'text-success'],
              ['duplicates', summary.duplicates, 'text-warning'],
              ['invalid', summary.invalid, 'text-danger'],
            ] as const
          ).map(([key, value, tone]) => (
            <li key={key} className="rounded-lg border p-3" data-testid={`summary-${key}`}>
              <p className="text-xs text-muted-foreground">{t(`summaryLabels.${key}`)}</p>
              <p className={cn('text-2xl font-semibold', tone)}>{value}</p>
            </li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">{t('draftNote')}</p>
      </Card>

      {error ? <Alert variant="error">{error}</Alert> : null}

      <Card className="p-0">
        <div className="flex flex-wrap gap-2 p-4" role="group" aria-label={t('filterLabel')}>
          {IMPORT_ROW_FILTERS.map((key) => (
            <Button
              key={key}
              size="sm"
              variant={filter === key ? 'default' : 'outline'}
              aria-pressed={filter === key}
              onClick={() => {
                setFilter(key);
                setPage(1);
              }}
            >
              {t(`filters.${key}`)}
            </Button>
          ))}
        </div>
        {rows.status === 'success' ? (
          <TableScroll label={t('rowsLabel')}>
            <table className="w-full text-sm">
              <caption className="sr-only">{t('rowsLabel')}</caption>
              <thead className="border-y bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2 text-start font-medium">
                    {t('row')}
                  </th>
                  <th scope="col" className="px-4 py-2 text-start font-medium">
                    {t('fields.date')}
                  </th>
                  <th scope="col" className="px-4 py-2 text-start font-medium">
                    {t('fields.description')}
                  </th>
                  <th scope="col" className="px-4 py-2 text-end font-medium">
                    {t('fields.amount')}
                  </th>
                  <th scope="col" className="px-4 py-2 text-start font-medium">
                    {t('check')}
                  </th>
                  <th scope="col" className="px-4 py-2 text-start font-medium">
                    {t('decision')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.data.data.map((row) => {
                  const n = row.normalized;
                  return (
                    <tr
                      key={row.id}
                      data-testid={`import-row-${String(row.rowNumber)}`}
                      className={cn(row.errors.length > 0 && 'bg-danger-soft/40')}
                    >
                      <td className="px-4 py-2 tabular-nums">{row.rowNumber}</td>
                      <td className="whitespace-nowrap px-4 py-2 tabular-nums">
                        {n
                          ? format.dateTime(new Date(`${n.date}T12:00:00Z`), {
                              dateStyle: 'medium',
                            })
                          : ''}
                      </td>
                      <td className="px-4 py-2">
                        <bdi>{n?.description ?? row.raw.filter(Boolean).join(' · ')}</bdi>
                        {n?.category || n?.counterparty ? (
                          <div className="text-xs text-muted-foreground">
                            {[n.category, n.counterparty].filter(Boolean).join(' · ')}
                          </div>
                        ) : null}
                      </td>
                      <td
                        className={cn(
                          'whitespace-nowrap px-4 py-2 text-end tabular-nums',
                          n?.direction === 'IN' && 'text-success',
                        )}
                      >
                        {n
                          ? `${n.direction === 'IN' ? '+' : '−'} ${formatAmount(n.amount, currency, locale)}`
                          : ''}
                      </td>
                      <td className="px-4 py-2 text-xs">
                        {row.errors.length > 0 ? (
                          <span className="text-danger">
                            {row.errors.map((code) => tErrors(code)).join(' · ')}
                          </span>
                        ) : row.duplicate ? (
                          <span className="text-warning">
                            {row.duplicate.row !== null
                              ? t('duplicateOfRow', { row: row.duplicate.row })
                              : t('duplicateOfTransaction')}
                          </span>
                        ) : row.warnings.length > 0 ? (
                          <span className="text-muted-foreground">
                            {row.warnings.map((code) => tErrors(code)).join(' · ')}
                          </span>
                        ) : (
                          <span className="text-success">{t('ok')}</span>
                        )}
                      </td>
                      <td className="px-4 py-2">
                        {row.errors.length > 0 ? (
                          <span className="text-xs text-muted-foreground">{t('rejected')}</span>
                        ) : (
                          <label className="flex items-center gap-2 text-xs">
                            <input
                              type="checkbox"
                              className="size-4 accent-[var(--primary)]"
                              checked={row.decision === 'IMPORT'}
                              onChange={(e) =>
                                void decide(row.id, e.target.checked ? 'IMPORT' : 'SKIP')
                              }
                            />
                            {t('importRow', { row: row.rowNumber })}
                          </label>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        ) : null}
        {rows.status === 'success' && rows.data.meta.total === 0 ? (
          <p className="px-4 pb-4 text-sm text-muted-foreground">{t('noRows')}</p>
        ) : null}
        {totalPages > 1 ? (
          <nav
            aria-label={t('pagination')}
            className="flex items-center justify-end gap-2 border-t px-4 py-3 text-sm"
          >
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1}
              onClick={() => {
                setPage(page - 1);
              }}
            >
              {t('previous')}
            </Button>
            <span>{t('pageOf', { page, pages: totalPages })}</span>
            <Button
              size="sm"
              variant="outline"
              disabled={page >= totalPages}
              onClick={() => {
                setPage(page + 1);
              }}
            >
              {t('next')}
            </Button>
          </nav>
        ) : null}
      </Card>

      <div className="flex flex-wrap justify-between gap-2">
        <div className="flex gap-2">
          <CancelButton batchId={batch.id} onCancelled={onCancel} />
          <Button variant="outline" onClick={onEditMapping}>
            {t('editMapping')}
          </Button>
        </div>
        <ConfirmButton
          disabled={busy || summary.toImport === 0}
          title={t('commitTitle', { count: summary.toImport })}
          description={t('commitDescription', { account: batch.account?.name ?? '' })}
          confirmLabel={t('commitConfirm')}
          onConfirm={() => void commit()}
        >
          {t('commit', { count: summary.toImport })}
        </ConfirmButton>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 8. Rapport
// ---------------------------------------------------------------------------

function ReportStep({ batch, onNew }: { batch: ImportBatchDto; onNew: () => void }) {
  const t = useTranslations('imports');
  const locale = useLocale();
  const organization = useOrganization();
  const errorMessage = useApiErrorMessage();
  const canValidate = useCan(Permission.TRANSACTIONS_VALIDATE);
  const [validated, setValidated] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const summary = batch.summary ?? {
    valid: 0,
    invalid: 0,
    duplicates: 0,
    toImport: 0,
    imported: 0,
  };
  const report = (fmt: 'csv' | 'xlsx') =>
    `/api/v1/orgs/${organization.id}/imports/${batch.id}/report?format=${fmt}&locale=${locale}`;

  const validate = async () => {
    setError(null);
    try {
      const result = await apiFetch<{ validated: number }>(
        `/orgs/${organization.id}/imports/${batch.id}/validate`,
        { method: 'POST' },
      );
      setValidated(result.validated);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  return (
    <Card className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">{t('reportTitle')}</h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3" aria-label={t('summary')}>
        <li className="rounded-lg border p-3" data-testid="report-imported">
          <p className="text-xs text-muted-foreground">{t('reportLabels.imported')}</p>
          <p className="text-2xl font-semibold text-success">{summary.imported}</p>
        </li>
        <li className="rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">{t('reportLabels.skipped')}</p>
          <p className="text-2xl font-semibold">{summary.valid - summary.imported}</p>
        </li>
        <li className="rounded-lg border p-3">
          <p className="text-xs text-muted-foreground">{t('reportLabels.rejected')}</p>
          <p className="text-2xl font-semibold text-danger">{summary.invalid}</p>
        </li>
      </ul>
      {validated !== null ? (
        <Alert variant="info">{t('validatedCount', { count: validated })}</Alert>
      ) : (
        <p className="text-sm text-muted-foreground">{t('reportDraft')}</p>
      )}
      {error ? <Alert variant="error">{error}</Alert> : null}
      <div className="flex flex-wrap gap-3 text-sm">
        <a href={report('csv')} download className="font-medium underline">
          {t('reportCsv')}
        </a>
        <a href={report('xlsx')} download className="font-medium underline">
          {t('reportXlsx')}
        </a>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="ghost" onClick={onNew}>
          {t('newImport')}
        </Button>
        <Link
          href={`/o/${organization.id}/transactions?importBatchId=${batch.id}`}
          className="inline-flex h-9 items-center rounded-md border bg-surface px-3 text-sm font-medium hover:bg-muted"
        >
          {t('seeTransactions')}
        </Link>
        {canValidate && validated === null && summary.imported > 0 ? (
          <ConfirmButton
            title={t('validateTitle', { count: summary.imported })}
            description={t('validateDescription')}
            confirmLabel={t('validateConfirm')}
            onConfirm={() => void validate()}
          >
            {t('validateAll', { count: summary.imported })}
          </ConfirmButton>
        ) : null}
      </div>
    </Card>
  );
}
