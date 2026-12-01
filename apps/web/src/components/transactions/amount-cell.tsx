import type { TransactionDto } from '@financepilot/contracts';
import { formatAmount } from '@/lib/money-format';
import { cn } from '@/lib/utils';

/**
 * Montant signé : le sens est porté par le signe (+ / −) ET la couleur, jamais par la couleur
 * seule (accessibilité). Une écriture annulée est barrée.
 */
export function AmountCell({
  transaction,
  locale,
}: {
  transaction: TransactionDto;
  locale: string;
}) {
  const sign = transaction.direction === 'IN' ? '+' : '−';
  return (
    <span
      className={cn(
        'whitespace-nowrap font-medium tabular-nums',
        transaction.status === 'VOIDED'
          ? 'text-muted-foreground line-through'
          : transaction.direction === 'IN'
            ? 'text-success'
            : 'text-foreground',
      )}
    >
      {sign}&nbsp;{formatAmount(transaction.amount, transaction.currency, locale)}
    </span>
  );
}
