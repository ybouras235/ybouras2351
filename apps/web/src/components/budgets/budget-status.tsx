import type { BudgetLineStatus, BudgetStatus } from '@financepilot/contracts';
import { AlertTriangle, CheckCircle2, OctagonAlert } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

const LIFECYCLE: Record<BudgetStatus, string> = {
  DRAFT: 'border border-dashed text-muted-foreground',
  ACTIVE: 'bg-success-soft text-success',
  ARCHIVED: 'bg-muted text-muted-foreground',
};

export function BudgetStatusBadge({ status }: { status: BudgetStatus }) {
  const t = useTranslations('budgets.statuses');
  return (
    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', LIFECYCLE[status])}>
      {t(status)}
    </span>
  );
}

const LINE = {
  ON_TRACK: { icon: CheckCircle2, text: 'text-success', bar: 'bg-success' },
  WARNING: { icon: AlertTriangle, text: 'text-warning', bar: 'bg-warning' },
  OVER: { icon: OctagonAlert, text: 'text-danger', bar: 'bg-danger' },
} as const;

/** État d'une ligne : icône + libellé (jamais la couleur seule). */
export function LineStatus({
  status,
  kind,
}: {
  status: BudgetLineStatus;
  kind: 'INCOME' | 'EXPENSE';
}) {
  const t = useTranslations('budgets.lineStatuses');
  const { icon: Icon, text } = LINE[status];
  return (
    <span
      className={cn('inline-flex items-center gap-1 whitespace-nowrap text-xs font-medium', text)}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {t(`${kind}.${status}`)}
    </span>
  );
}

/** Jauge de consommation : remplissage plafonné à 100 %, la valeur exacte est affichée à côté. */
export function ConsumptionBar({
  ratio,
  status,
}: {
  ratio: string | null;
  status: BudgetLineStatus;
}) {
  const width =
    ratio === null
      ? status === 'OVER'
        ? 100
        : 0
      : Math.min(100, Math.max(0, Number(ratio) * 100));
  return (
    <div className="h-2 w-full min-w-16 rounded-full bg-muted" aria-hidden="true">
      <div
        className={cn('h-2 rounded-full', LINE[status].bar)}
        style={{ width: `${String(width)}%` }}
      />
    </div>
  );
}
