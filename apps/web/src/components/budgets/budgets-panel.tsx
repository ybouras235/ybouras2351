'use client';

import {
  BUDGET_PERIODICITIES,
  type BudgetAlertDto,
  type BudgetDetailDto,
  type BudgetPeriodicity,
  type BudgetSummaryDto,
  Permission,
} from '@financepilot/contracts';
import { PiggyBank, Plus } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { EmptyState } from '@/components/empty-state';
import { useCan, useOrganization } from '@/components/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { TableScroll } from '@/components/ui/table-scroll';
import { Link, useRouter } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { formatAmount } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';
import { BudgetAlerts } from './budget-alerts';
import { BudgetStatusBadge, ConsumptionBar } from './budget-status';

export function BudgetsPanel() {
  const t = useTranslations('budgets');
  const locale = useLocale();
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const organization = useOrganization();
  const canWrite = useCan(Permission.BUDGETS_WRITE);
  const [showArchived, setShowArchived] = useState(false);
  const [list] = useResource<BudgetSummaryDto[]>(
    `/orgs/${organization.id}/budgets?includeArchived=${String(showArchived)}`,
  );
  const [alerts] = useResource<BudgetAlertDto[]>(`/orgs/${organization.id}/budgets/alerts`);
  const [creating, setCreating] = useState(false);
  const month = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), { month: 'short', year: 'numeric' });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-3xl text-sm text-muted-foreground">{t('intro')}</p>
        {canWrite ? (
          <Button
            onClick={() => {
              setCreating(true);
            }}
          >
            <Plus aria-hidden="true" />
            {t('new')}
          </Button>
        ) : null}
      </div>

      {alerts.status === 'success' && alerts.data.length > 0 ? (
        <BudgetAlerts alerts={alerts.data} />
      ) : null}

      <Card className="p-0">
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 pt-5">
          <h2 className="text-base font-semibold">{t('listTitle')}</h2>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-[var(--primary)]"
              checked={showArchived}
              onChange={(e) => {
                setShowArchived(e.target.checked);
              }}
            />
            {t('showArchived')}
          </label>
        </div>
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
        {list.status === 'success' && list.data.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={PiggyBank}
              title={t('emptyTitle')}
              description={t('emptyDescription')}
            />
          </div>
        ) : null}
        {list.status === 'success' && list.data.length > 0 ? (
          <TableScroll label={t('listTitle')}>
            <table className="mt-3 w-full text-sm">
              <caption className="sr-only">{t('listTitle')}</caption>
              <thead className="border-y bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2 text-start font-medium">
                    {t('name')}
                  </th>
                  <th scope="col" className="hidden px-4 py-2 text-start font-medium md:table-cell">
                    {t('period')}
                  </th>
                  <th scope="col" className="px-4 py-2 text-start font-medium">
                    {t('expenses')}
                  </th>
                  <th scope="col" className="hidden px-4 py-2 text-start font-medium sm:table-cell">
                    {t('status')}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {list.data.map((budget) => {
                  const ratio =
                    budget.expenseBudget === '0.00'
                      ? null
                      : String(Number(budget.expenseActual) / Number(budget.expenseBudget));
                  return (
                    <tr key={budget.id} data-testid={`budget-${budget.name}`}>
                      <td className="px-4 py-3">
                        <Link
                          href={`/o/${organization.id}/budgets/${budget.id}`}
                          className="font-medium hover:underline"
                        >
                          <bdi>{budget.name}</bdi>
                        </Link>
                        <div className="text-xs text-muted-foreground">
                          {t(`periodicities.${budget.periodicity}`)}
                          {budget.revisionNumber > 1
                            ? ` · ${t('revision', { number: budget.revisionNumber })}`
                            : ''}
                        </div>
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 md:table-cell">
                        {t('range', { from: month(budget.startDate), to: month(budget.endDate) })}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="w-32">
                            <ConsumptionBar
                              ratio={ratio}
                              status={budget.alerts > 0 ? 'WARNING' : 'ON_TRACK'}
                            />
                          </div>
                          <span className="whitespace-nowrap text-xs tabular-nums">
                            {t('consumed', {
                              actual: formatAmount(budget.expenseActual, budget.currency, locale),
                              budget: formatAmount(budget.expenseBudget, budget.currency, locale),
                            })}
                          </span>
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 sm:table-cell">
                        <div className="flex flex-wrap items-center gap-2">
                          <BudgetStatusBadge status={budget.status} />
                          {budget.alerts > 0 ? (
                            <span className="rounded-full bg-danger-soft px-2 py-0.5 text-xs font-medium text-danger">
                              {t('alertCount', { count: budget.alerts })}
                            </span>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableScroll>
        ) : null}
      </Card>
      <p className="text-xs text-muted-foreground">{t('actualNote')}</p>
      {canWrite ? (
        <CreateBudgetDialog
          open={creating}
          onClose={() => {
            setCreating(false);
          }}
        />
      ) : null}
    </div>
  );
}

function CreateBudgetDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useTranslations('budgets');
  const organization = useOrganization();
  const router = useRouter();
  const errorMessage = useApiErrorMessage();
  const id = useId();
  const nextYear = String(new Date().getFullYear() + 1);
  const [name, setName] = useState(t('defaultName', { year: nextYear }));
  const [periodicity, setPeriodicity] = useState<BudgetPeriodicity>('MONTHLY');
  const [start, setStart] = useState(`${nextYear}-01`);
  const [threshold, setThreshold] = useState('90');
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    try {
      const created = await apiFetch<BudgetDetailDto>(`/orgs/${organization.id}/budgets`, {
        method: 'POST',
        body: {
          name,
          periodicity,
          startDate: `${start}-01`,
          alertThresholdPercent: Number(threshold),
        },
      });
      router.push(`/o/${organization.id}/budgets/${created.id}`);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t('createTitle')}
      description={t('createDescription')}
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        {error ? <Alert variant="error">{error}</Alert> : null}
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${id}-name`} className="font-medium">
            {t('name')}
          </label>
          <Input
            id={`${id}-name`}
            value={name}
            required
            maxLength={120}
            onChange={(e) => {
              setName(e.target.value);
            }}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor={`${id}-periodicity`} className="font-medium">
              {t('periodicity')}
            </label>
            <Select
              id={`${id}-periodicity`}
              value={periodicity}
              onChange={(e) => {
                setPeriodicity(e.target.value as BudgetPeriodicity);
              }}
            >
              {BUDGET_PERIODICITIES.map((p) => (
                <option key={p} value={p}>
                  {t(`periodicities.${p}`)}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor={`${id}-start`} className="font-medium">
              {t('startMonth')}
            </label>
            <Input
              id={`${id}-start`}
              type="month"
              value={start}
              required
              onChange={(e) => {
                setStart(e.target.value);
              }}
            />
          </div>
        </div>
        <div className="flex flex-col gap-1 text-sm">
          <label htmlFor={`${id}-threshold`} className="font-medium">
            {t('threshold')}
          </label>
          <Input
            id={`${id}-threshold`}
            type="number"
            min={50}
            max={100}
            value={threshold}
            onChange={(e) => {
              setThreshold(e.target.value);
            }}
          />
          <p className="text-xs text-muted-foreground">{t('thresholdHelp')}</p>
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('back')}
          </Button>
          <Button type="submit" disabled={!name.trim() || !/^\d{4}-\d{2}$/.test(start)}>
            {t('create')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
