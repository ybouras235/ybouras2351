import { type DocumentLifecycle, type DocumentStatus } from '@financepilot/contracts';
import { Money } from '@financepilot/money';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Statut affiché d'un document (arbitrage A6), jamais stocké :
 * brouillon, annulé, payé (reste dû nul), en retard (échéance dépassée), partiellement payé, émis.
 */
export function documentStatus(input: {
  lifecycle: DocumentLifecycle;
  total: Money;
  paid: Money;
  dueDate: string;
  today: string;
}): { status: DocumentStatus; remaining: Money; overdueDays: number } {
  const remaining = input.total.minus(input.paid);
  if (input.lifecycle === 'DRAFT') return { status: 'DRAFT', remaining, overdueDays: 0 };
  if (input.lifecycle === 'CANCELLED')
    return { status: 'CANCELLED', remaining: Money.zero(input.total.currency), overdueDays: 0 };
  if (!remaining.isPositive()) return { status: 'PAID', remaining, overdueDays: 0 };
  if (input.dueDate < input.today) {
    const days = Math.round((Date.parse(input.today) - Date.parse(input.dueDate)) / DAY_MS);
    return { status: 'OVERDUE', remaining, overdueDays: days };
  }
  return {
    status: input.paid.isPositive() ? 'PARTIALLY_PAID' : 'ISSUED',
    remaining,
    overdueDays: 0,
  };
}

export type DocumentRuleViolation =
  | 'DOCUMENT_NOT_DRAFT'
  | 'DOCUMENT_NOT_ISSUED'
  | 'DOCUMENT_HAS_PAYMENTS'
  | 'PAYMENT_EXCEEDS_BALANCE'
  | 'PAYMENT_CURRENCY_MISMATCH'
  | 'PAYMENT_BEFORE_ISSUE_DATE'
  | 'COUNTERPARTY_KIND_MISMATCH'
  | 'COUNTERPARTY_ARCHIVED'
  | 'DOCUMENT_TOTAL_ZERO';

/**
 * Un paiement ne s'enregistre que sur un document émis, dans sa devise (pas de conversion
 * implicite), à une date postérieure ou égale à l'émission, et sans dépasser le reste dû
 * (en comptant les paiements en brouillon, pour ne jamais encaisser deux fois).
 */
export function checkPayment(input: {
  lifecycle: DocumentLifecycle;
  documentCurrency: string;
  accountCurrency: string;
  issueDate: string;
  date: string;
  total: Money;
  /** Paiements non annulés déjà enregistrés (brouillons compris). */
  committed: Money;
  amount: Money;
}): DocumentRuleViolation | null {
  if (input.lifecycle !== 'ISSUED') return 'DOCUMENT_NOT_ISSUED';
  if (input.accountCurrency !== input.documentCurrency) return 'PAYMENT_CURRENCY_MISMATCH';
  if (input.date < input.issueDate) return 'PAYMENT_BEFORE_ISSUE_DATE';
  if (input.committed.plus(input.amount).greaterThan(input.total)) return 'PAYMENT_EXCEEDS_BALANCE';
  return null;
}

/** Nature du tiers attendue : client pour une facture émise ou un revenu, fournisseur sinon. */
export function expectedCounterpartyKind(
  kind: 'INVOICE' | 'BILL' | 'INCOME' | 'EXPENSE',
): 'CUSTOMER' | 'SUPPLIER' {
  return kind === 'INVOICE' || kind === 'INCOME' ? 'CUSTOMER' : 'SUPPLIER';
}

export function checkCounterparty(input: {
  expected: 'CUSTOMER' | 'SUPPLIER';
  counterparty: { kind: 'CUSTOMER' | 'SUPPLIER'; archived: boolean };
}): DocumentRuleViolation | null {
  if (input.counterparty.kind !== input.expected) return 'COUNTERPARTY_KIND_MISMATCH';
  if (input.counterparty.archived) return 'COUNTERPARTY_ARCHIVED';
  return null;
}
