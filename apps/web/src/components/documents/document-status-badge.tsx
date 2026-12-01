import type { DocumentStatus } from '@financepilot/contracts';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

const STYLES: Record<DocumentStatus, string> = {
  DRAFT: 'border border-dashed text-muted-foreground',
  ISSUED: 'bg-accent text-accent-foreground',
  PARTIALLY_PAID: 'bg-warning-soft text-warning',
  PAID: 'bg-success-soft text-success',
  OVERDUE: 'bg-danger-soft text-danger',
  CANCELLED: 'bg-muted text-muted-foreground line-through',
};

export function DocumentStatusBadge({ status }: { status: DocumentStatus }) {
  const t = useTranslations('documentStatuses');
  return (
    <span
      className={cn(
        'whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium',
        STYLES[status],
      )}
    >
      {t(status)}
    </span>
  );
}
