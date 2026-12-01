'use client';

import {
  type BudgetCellDto,
  type BudgetDetailDto,
  type BudgetLineDto,
  type CategoryDto,
  Permission,
} from '@financepilot/contracts';
import { Trash2 } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useCan, useOrganization } from '@/components/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { Input, Select } from '@/components/ui/input';
import { TableScroll } from '@/components/ui/table-scroll';
import { Link, useRouter } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { formatAmount, numberLocale, parseUserAmount } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';
import { cn } from '@/lib/utils';
import { BudgetStatusBadge, ConsumptionBar, LineStatus } from './budget-status';

export function BudgetDetail({ budgetId }: { budgetId: string }) {
  const t = useTranslations('budgets');
  const organization = useOrganization();
  const errorMessage = useApiErrorMessage();
  const [budget, reload] = useResource<BudgetDetailDto>(
    `/orgs/${organization.id}/budgets/${budgetId}`,
  );
  if (budget.status === 'loading') return <p role="status">{t('loading')}</p>;
  if (budget.status === 'error') return <Alert variant="error">{errorMessage(budget.error)}</Alert>;
  return (
    <Body
      key={`${budget.data.id}-${String(budget.data.version)}`}
      budget={budget.data}
      reload={reload}
    />
  );
}

function Body({ budget, reload }: { budget: BudgetDetailDto; reload: () => void }) {
  const t = useTranslations('budgets');
  const format = useFormatter();
  const organization = useOrganization();
  const router = useRouter();
  const errorMessage = useApiErrorMessage();
  const canWrite = useCan(Permission.BUDGETS_WRITE);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState(budget.status === 'DRAFT' && budget.lines.length === 0);
  const path = `/orgs/${organization.id}/budgets/${budget.id}`;
  const month = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), { month: 'long', year: 'numeric' });

  const act = async (action: string, then?: (result: BudgetDetailDto) => void) => {
    setError(null);
    try {
      const result = await apiFetch<BudgetDetailDto>(`${path}/${action}`, { method: 'POST' });
      if (then) then(result);
      else reload();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-semibold" data-testid="budget-name">
              <bdi>{budget.name}</bdi>
            </h2>
            <BudgetStatusBadge status={budget.status} />
            {budget.revisionNumber > 1 ? (
              <span className="text-xs text-muted-foreground">
                {t('revision', { number: budget.revisionNumber })}
              </span>
            ) : null}
          </div>
          <p className="text-sm text-muted-foreground">
            {t(`periodicities.${budget.periodicity}`)} ·{' '}
            {t('range', { from: month(budget.startDate), to: month(budget.endDate) })} ·{' '}
            {t('thresholdShort', { percent: budget.alertThresholdPercent })} · {budget.currency}
          </p>
        </div>
        {canWrite ? (
          <div className="flex flex-wrap gap-2">
            {budget.status === 'DRAFT' && !editing ? (
              <Button
                variant="outline"
                onClick={() => {
                  setEditing(true);
                }}
              >
                {t('editLines')}
              </Button>
            ) : null}
            {budget.status === 'DRAFT' && !editing ? (
              <ConfirmButton
                title={t('activateTitle')}
                description={
                  budget.revisionOf ? t('activateRevisionDescription') : t('activateDescription')
                }
                confirmLabel={t('activate')}
                disabled={budget.lines.length === 0}
                onConfirm={() => void act('activate')}
              >
                {t('activate')}
              </ConfirmButton>
            ) : null}
            {budget.status === 'ACTIVE' ? (
              <Button
                variant="outline"
                onClick={() =>
                  void act('revise', (r) => {
                    router.push(`/o/${organization.id}/budgets/${r.id}`);
                  })
                }
              >
                {t('revise')}
              </Button>
            ) : null}
            {budget.status === 'ACTIVE' ? (
              <ConfirmButton
                variant="ghost"
                title={t('archiveTitle')}
                description={t('archiveDescription')}
                confirmLabel={t('archive')}
                onConfirm={() => void act('archive')}
              >
                {t('archive')}
              </ConfirmButton>
            ) : null}
            {budget.status === 'DRAFT' ? (
              <ConfirmButton
                variant="ghost"
                title={t('deleteTitle')}
                description={t('deleteDescription')}
                confirmLabel={t('delete')}
                onConfirm={() => {
                  void apiFetch(path, { method: 'DELETE' })
                    .then(() => {
                      router.push(`/o/${organization.id}/budgets`);
                    })
                    .catch((caught: unknown) => {
                      setError(errorMessage(caught));
                    });
                }}
              >
                {t('delete')}
              </ConfirmButton>
            ) : null}
          </div>
        ) : null}
      </div>
      {budget.revisionOf && budget.status === 'DRAFT' ? (
        <Alert variant="info">
          {t('revisionNotice')}{' '}
          <Link href={`/o/${organization.id}/budgets/${budget.revisionOf}`} className="underline">
            {t('seeCurrent')}
          </Link>
        </Alert>
      ) : null}
      {budget.unconvertedCurrencies.length > 0 ? (
        <Alert variant="error">
          {t('unconverted', { currencies: budget.unconvertedCurrencies.join(', ') })}
        </Alert>
      ) : null}
      {error ? <Alert variant="error">{error}</Alert> : null}

      {editing && canWrite ? (
        <LinesEditor
          budget={budget}
          onSaved={() => {
            setEditing(false);
            reload();
          }}
          onCancel={() => {
            setEditing(false);
          }}
        />
      ) : (
        <Comparison budget={budget} />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Saisie des montants (brouillon)
// ---------------------------------------------------------------------------

function LinesEditor({
  budget,
  onSaved,
  onCancel,
}: {
  budget: BudgetDetailDto;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const t = useTranslations('budgets');
  const format = useFormatter();
  const organization = useOrganization();
  const errorMessage = useApiErrorMessage();
  const id = useId();
  const [categories] = useResource<CategoryDto[]>(`/orgs/${organization.id}/categories`);
  const initial = Object.fromEntries(
    budget.lines.map((line) => [
      line.category.id,
      line.periods.map((p) => (p.budget === '0.00' ? '' : p.budget)),
    ]),
  );
  const [rows, setRows] = useState<Record<string, string[]>>(initial);
  const [adding, setAdding] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const all = categories.status === 'success' ? categories.data.filter((c) => !c.archived) : [];
  const byId = new Map(all.map((c) => [c.id, c]));
  const count = budget.periods.length;
  const selected = Object.keys(rows);
  const blocked = new Set(
    selected.flatMap((sid) => [
      sid,
      ...all.filter((c) => c.parentId === sid).map((c) => c.id),
      byId.get(sid)?.parentId ?? '',
    ]),
  );
  const available = all.filter((c) => !blocked.has(c.id));
  const label = (p: { start: string }) =>
    format.dateTime(
      new Date(`${p.start}T12:00:00Z`),
      count === 12 ? { month: 'short' } : { month: 'short', year: '2-digit' },
    );
  const invalid = Object.values(rows).some((amounts) =>
    amounts.some((a) => a.trim() !== '' && (parseUserAmount(a) ?? '-').startsWith('-')),
  );

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await apiFetch(`/orgs/${organization.id}/budgets/${budget.id}/lines`, {
        method: 'PUT',
        body: {
          version: budget.version,
          lines: Object.entries(rows).map(([categoryId, amounts]) => ({
            categoryId,
            amounts: amounts.map((a) => (a.trim() === '' ? '0' : (parseUserAmount(a) ?? '0'))),
          })),
        },
      });
      onSaved();
    } catch (caught) {
      setError(errorMessage(caught));
      setSaving(false);
    }
  };

  return (
    <Card className="flex flex-col gap-4">
      <div>
        <h2 className="text-lg font-semibold">{t('editorTitle')}</h2>
        <p className="text-sm text-muted-foreground">
          {t('editorHelp', { currency: budget.currency })}
        </p>
      </div>
      {error ? <Alert variant="error">{error}</Alert> : null}
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${id}-add`} className="font-medium">
            {t('addCategory')}
          </label>
          <Select
            id={`${id}-add`}
            value={adding}
            onChange={(e) => {
              setAdding(e.target.value);
            }}
            className="min-w-64"
          >
            <option value="">—</option>
            {(['EXPENSE', 'INCOME'] as const).map((kind) => (
              <optgroup key={kind} label={t(`kinds.${kind}`)}>
                {available
                  .filter((c) => c.kind === kind)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.parentId ? `— ${c.name}` : c.name}
                    </option>
                  ))}
              </optgroup>
            ))}
          </Select>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={!adding}
          onClick={() => {
            setRows({ ...rows, [adding]: Array.from({ length: count }, () => '') });
            setAdding('');
          }}
        >
          {t('add')}
        </Button>
      </div>

      {selected.length > 0 ? (
        <TableScroll label={t('editorTitle')}>
          <table className="w-full text-sm">
            <caption className="sr-only">{t('editorTitle')}</caption>
            <thead className="border-y bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th
                  scope="col"
                  className="sticky start-0 bg-muted px-3 py-2 text-start font-medium"
                >
                  {t('category')}
                </th>
                {budget.periods.map((p) => (
                  <th
                    key={p.index}
                    scope="col"
                    className="px-2 py-2 text-end font-medium capitalize"
                  >
                    {label(p)}
                  </th>
                ))}
                <th scope="col" className="px-2 py-2">
                  <span className="sr-only">{t('actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {selected.map((categoryId) => {
                const category =
                  byId.get(categoryId) ??
                  budget.lines.find((l) => l.category.id === categoryId)?.category;
                const amounts = rows[categoryId] ?? [];
                const name = category?.name ?? '';
                return (
                  <tr key={categoryId} data-testid={`editor-${name}`}>
                    <th
                      scope="row"
                      className="sticky start-0 bg-surface px-3 py-2 text-start font-medium"
                    >
                      <bdi>{name}</bdi>
                      <div className="text-xs font-normal text-muted-foreground">
                        {category ? t(`kinds.${category.kind}`) : ''}
                      </div>
                    </th>
                    {amounts.map((value, index) => (
                      <td key={index} className="px-1 py-1">
                        <Input
                          inputMode="decimal"
                          className="w-24 text-end tabular-nums"
                          aria-label={t('amountLabel', {
                            category: name,
                            period: label(budget.periods[index] ?? { start: budget.startDate }),
                          })}
                          value={value}
                          onChange={(e) => {
                            const next = [...amounts];
                            next[index] = e.target.value;
                            setRows({ ...rows, [categoryId]: next });
                          }}
                        />
                      </td>
                    ))}
                    <td className="whitespace-nowrap px-2 py-1">
                      {count > 1 ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setRows({ ...rows, [categoryId]: amounts.map(() => amounts[0] ?? '') });
                          }}
                        >
                          {t('fillRow')}
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        aria-label={t('removeLabel', { category: name })}
                        onClick={() => {
                          setRows(
                            Object.fromEntries(
                              Object.entries(rows).filter(([key]) => key !== categoryId),
                            ),
                          );
                        }}
                      >
                        <Trash2 aria-hidden="true" />
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableScroll>
      ) : (
        <p className="text-sm text-muted-foreground">{t('noLines')}</p>
      )}
      {invalid ? <Alert variant="error">{t('invalidAmount')}</Alert> : null}
      <div className="flex justify-end gap-2">
        {budget.lines.length > 0 ? (
          <Button variant="outline" onClick={onCancel}>
            {t('back')}
          </Button>
        ) : null}
        <Button disabled={saving || invalid} onClick={() => void save()}>
          {t('saveLines')}
        </Button>
      </div>
    </Card>
  );
}

// ---------------------------------------------------------------------------
// Comparaison budget / réel
// ---------------------------------------------------------------------------

function Comparison({ budget }: { budget: BudgetDetailDto }) {
  const t = useTranslations('budgets');
  const locale = useLocale();
  const format = useFormatter();
  const id = useId();
  const [period, setPeriod] = useState<string>(
    budget.currentPeriod === null ? 'all' : String(budget.currentPeriod),
  );
  const money = (value: string) => formatAmount(value, budget.currency, locale);
  const percent = (ratio: string | null) =>
    ratio === null
      ? '—'
      : new Intl.NumberFormat(numberLocale(locale), {
          style: 'percent',
          maximumFractionDigits: 1,
        }).format(Number(ratio));
  const pick = (cells: BudgetCellDto[], total: BudgetCellDto) =>
    period === 'all' ? total : (cells[Number(period)] ?? total);
  const periodLabel = (p: { start: string; end: string }) =>
    budget.periods.length === 1
      ? t('wholeBudget')
      : budget.periods.length === 12
        ? format.dateTime(new Date(`${p.start}T12:00:00Z`), { month: 'long', year: 'numeric' })
        : t('quarter', {
            from: format.dateTime(new Date(`${p.start}T12:00:00Z`), { month: 'short' }),
            to: format.dateTime(new Date(`${p.end}T12:00:00Z`), {
              month: 'short',
              year: 'numeric',
            }),
          });

  if (budget.lines.length === 0)
    return <p className="text-sm text-muted-foreground">{t('noLines')}</p>;

  const section = (kind: 'INCOME' | 'EXPENSE') => {
    const lines = budget.lines.filter((l) => l.category.kind === kind);
    if (lines.length === 0) return null;
    const total = pick(budget.totals[kind], budget.totalsAll[kind]);
    return (
      <tbody key={kind} className="divide-y">
        <tr className="bg-muted/30">
          <th
            colSpan={6}
            scope="colgroup"
            className="px-4 py-2 text-start text-xs font-semibold uppercase text-muted-foreground"
          >
            {t(`kinds.${kind}`)}
          </th>
        </tr>
        {lines.map((line: BudgetLineDto) => {
          const cell = pick(line.periods, line.total);
          return (
            <tr key={line.category.id} data-testid={`line-${line.category.name}`}>
              <th scope="row" className="px-4 py-2 text-start font-medium">
                <span className="inline-flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    className="size-2 rounded-full"
                    style={{ backgroundColor: line.category.color }}
                  />
                  <bdi>{line.category.name}</bdi>
                </span>
              </th>
              <td className="whitespace-nowrap px-4 py-2 text-end tabular-nums">
                {money(cell.budget)}
              </td>
              <td className="whitespace-nowrap px-4 py-2 text-end tabular-nums">
                {money(cell.actual)}
              </td>
              <td
                className={cn(
                  'whitespace-nowrap px-4 py-2 text-end tabular-nums',
                  kind === 'EXPENSE' && cell.status === 'OVER' && 'text-danger',
                )}
              >
                {cell.variance.startsWith('-') ? money(cell.variance) : `+${money(cell.variance)}`}
              </td>
              <td className="px-4 py-2">
                <div className="flex items-center gap-2">
                  <div className="hidden w-24 sm:block">
                    <ConsumptionBar ratio={cell.ratio} status={cell.status} />
                  </div>
                  <span className="text-xs tabular-nums">{percent(cell.ratio)}</span>
                </div>
              </td>
              <td className="px-4 py-2">
                <LineStatus status={cell.status} kind={kind} />
              </td>
            </tr>
          );
        })}
        <tr className="font-semibold">
          <th scope="row" className="px-4 py-2 text-start">
            {t(`totals.${kind}`)}
          </th>
          <td className="whitespace-nowrap px-4 py-2 text-end tabular-nums">
            {money(total.budget)}
          </td>
          <td
            className="whitespace-nowrap px-4 py-2 text-end tabular-nums"
            data-testid={`total-actual-${kind}`}
          >
            {money(total.actual)}
          </td>
          <td className="whitespace-nowrap px-4 py-2 text-end tabular-nums">
            {total.variance.startsWith('-') ? money(total.variance) : `+${money(total.variance)}`}
          </td>
          <td className="px-4 py-2 text-xs tabular-nums">{percent(total.ratio)}</td>
          <td className="px-4 py-2">
            <LineStatus status={total.status} kind={kind} />
          </td>
        </tr>
      </tbody>
    );
  };

  return (
    <Card className="flex flex-col gap-4 p-0">
      <div className="flex flex-wrap items-end justify-between gap-3 px-6 pt-5">
        <h2 className="text-lg font-semibold">{t('comparisonTitle')}</h2>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${id}-period`} className="font-medium">
            {t('periodSelect')}
          </label>
          <Select
            id={`${id}-period`}
            value={period}
            onChange={(e) => {
              setPeriod(e.target.value);
            }}
          >
            <option value="all">{t('wholeBudget')}</option>
            {budget.periods.length > 1
              ? budget.periods.map((p) => (
                  <option key={p.index} value={p.index}>
                    {periodLabel(p)}
                    {p.index === budget.currentPeriod ? ` (${t('current')})` : ''}
                  </option>
                ))
              : null}
          </Select>
        </div>
      </div>
      <TableScroll label={t('comparisonTitle')}>
        <table className="w-full text-sm">
          <caption className="sr-only">{t('comparisonTitle')}</caption>
          <thead className="border-y bg-muted/50 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2 text-start font-medium">
                {t('category')}
              </th>
              <th scope="col" className="px-4 py-2 text-end font-medium">
                {t('budgeted')}
              </th>
              <th scope="col" className="px-4 py-2 text-end font-medium">
                {t('actual')}
              </th>
              <th scope="col" className="px-4 py-2 text-end font-medium">
                {t('variance')}
              </th>
              <th scope="col" className="px-4 py-2 text-start font-medium">
                {t('ratio')}
              </th>
              <th scope="col" className="px-4 py-2 text-start font-medium">
                {t('status')}
              </th>
            </tr>
          </thead>
          {section('INCOME')}
          {section('EXPENSE')}
        </table>
      </TableScroll>
      <p className="px-6 pb-5 text-xs text-muted-foreground">{t('actualNote')}</p>
    </Card>
  );
}
