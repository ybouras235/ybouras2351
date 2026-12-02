import {
  type AgedBalanceDto,
  type BudgetAlertDto,
  type ForecastDto,
  type NotificationParams,
  type NotificationType,
  Permission,
} from '@financepilot/contracts';

/** Fenêtres des alertes quotidiennes. */
export const ALERT_WINDOWS = {
  /** Une facture client est signalée pendant ses 7 premiers jours de retard. */
  overdueMaxDays: 7,
  /** Une facture fournisseur est signalée 3 jours avant son échéance. */
  billDueWithinDays: 3,
  /** Horizon de la prévision surveillée (solde faible). */
  forecastHorizon: '30',
} as const;

export type OrgAlert = {
  [T in NotificationType]: {
    type: T;
    params: NotificationParams[T];
    link: string;
    /** Clé de déduplication : la même situation n'est signalée qu'une fois. */
    dedupeKey: string;
    /** Seuls les membres qui ont cette permission sont notifiés. */
    permission: Permission;
  };
}[NotificationType];

export interface AlertSources {
  organizationId: string;
  baseCurrency: string;
  invoices: AgedBalanceDto;
  bills: AgedBalanceDto;
  budgets: BudgetAlertDto[];
  forecast: ForecastDto | null;
}

/** Semaine ISO (« 2026-W49 ») : l'alerte de solde faible est répétée au plus une fois par semaine. */
export function isoWeek(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
  const week = Math.ceil(((d.getTime() - yearStart) / 86_400_000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Alertes d'une organisation à partir des calculs existants (balance âgée, budgets, prévision). */
export function buildAlerts(sources: AlertSources): OrgAlert[] {
  const base = `/o/${sources.organizationId}`;
  const alerts: OrgAlert[] = [];

  for (const d of sources.invoices.documents) {
    if (d.daysPastDue < 1 || d.daysPastDue > ALERT_WINDOWS.overdueMaxDays) continue;
    alerts.push({
      type: 'INVOICE_OVERDUE',
      params: {
        reference: d.reference,
        counterparty: d.counterparty?.name ?? null,
        remaining: d.remaining,
        currency: d.currency,
        dueDate: d.dueDate,
        daysPastDue: d.daysPastDue,
      },
      link: `${base}/receivables`,
      dedupeKey: `invoice-overdue:${d.id}:${d.dueDate}`,
      permission: Permission.DOCUMENTS_READ,
    });
  }

  for (const d of sources.bills.documents) {
    const daysUntilDue = 0 - d.daysPastDue; // jamais « -0 »
    if (daysUntilDue < 0 || daysUntilDue > ALERT_WINDOWS.billDueWithinDays) continue;
    alerts.push({
      type: 'BILL_DUE_SOON',
      params: {
        reference: d.reference,
        counterparty: d.counterparty?.name ?? null,
        remaining: d.remaining,
        currency: d.currency,
        dueDate: d.dueDate,
        daysUntilDue,
      },
      link: `${base}/payables`,
      dedupeKey: `bill-due:${d.id}:${d.dueDate}`,
      permission: Permission.DOCUMENTS_READ,
    });
  }

  for (const a of sources.budgets) {
    if (a.cell.status === 'ON_TRACK') continue;
    const over = a.cell.status === 'OVER';
    const params = {
      budget: a.budget.name,
      category: a.category.name,
      actual: a.cell.actual,
      budgeted: a.cell.budget,
      currency: sources.baseCurrency,
      periodStart: a.period.start,
      periodEnd: a.period.end,
      ratio: a.cell.ratio,
    };
    const key = `budget:${a.budget.id}:${a.category.id}:${a.period.start}`;
    const link = `${base}/budgets/${a.budget.id}`;
    alerts.push(
      over
        ? {
            type: 'BUDGET_EXCEEDED',
            params,
            link,
            dedupeKey: `${key}:over`,
            permission: Permission.BUDGETS_READ,
          }
        : {
            type: 'BUDGET_WARNING',
            params,
            link,
            dedupeKey: `${key}:warning`,
            permission: Permission.BUDGETS_READ,
          },
    );
  }

  const forecast = sources.forecast;
  const central = forecast?.scenarios.find((s) => s.key === 'central');
  if (forecast && forecast.startBalance !== null && central?.lowBalanceDate) {
    alerts.push({
      type: 'LOW_CASH',
      params: {
        date: central.lowBalanceDate,
        minBalance: central.minBalance,
        currency: forecast.baseCurrency,
        threshold: forecast.threshold,
      },
      link: `${base}/treasury`,
      dedupeKey: `low-cash:${isoWeek(forecast.today)}`,
      permission: Permission.ACCOUNTS_READ,
    });
  }

  return alerts;
}
