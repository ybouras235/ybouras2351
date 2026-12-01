import type { TransactionStatus } from '@financepilot/contracts';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

const STYLES: Record<TransactionStatus, string> = {
  DRAFT: 'border border-dashed text-muted-foreground',
  VALIDATED: 'bg-success-soft text-success',
  VOIDED: 'bg-danger-soft text-danger',
};

export function StatusBadge({ status }: { status: TransactionStatus }) {
  const t = useTranslations('transactionStatuses');
  return (
    <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', STYLES[status])}>
      {t(status)}
    </span>
  );
}
