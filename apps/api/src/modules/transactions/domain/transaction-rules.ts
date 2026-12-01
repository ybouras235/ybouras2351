import {
  type CategoryKind,
  type TransactionDirection,
  type TransactionStatus,
  type TransactionType,
} from '@financepilot/contracts';

export type TransactionRuleViolation =
  | 'ACCOUNT_INACTIVE'
  | 'DATE_BEFORE_OPENING_BALANCE'
  | 'CATEGORY_KIND_MISMATCH'
  | 'CATEGORY_ARCHIVED'
  | 'CATEGORY_NOT_ALLOWED'
  | 'DIRECTION_REQUIRED'
  | 'TRANSACTION_NOT_DRAFT'
  | 'TRANSACTION_ALREADY_VOIDED'
  | 'TRANSFER_EDIT_NOT_SUPPORTED'
  | 'TRANSFER_AMOUNT_REQUIRED';

/** Sens d'une écriture : imposé pour un revenu (entrée) ou une dépense (sortie), choisi pour un ajustement. */
export function resolveDirection(
  type: Exclude<TransactionType, 'TRANSFER'>,
  requested: TransactionDirection | undefined,
): TransactionDirection | TransactionRuleViolation {
  if (type === 'INCOME') return 'IN';
  if (type === 'EXPENSE') return 'OUT';
  return requested ?? 'DIRECTION_REQUIRED';
}

/** Une écriture se rattache à un compte actif, à une date postérieure ou égale à son solde initial. */
export function checkAccount(input: {
  account: { isActive: boolean; openingBalanceDate: string };
  date: string;
}): TransactionRuleViolation | null {
  if (!input.account.isActive) return 'ACCOUNT_INACTIVE';
  if (input.date < input.account.openingBalanceDate) return 'DATE_BEFORE_OPENING_BALANCE';
  return null;
}

/** Catégorie : de même nature que le type (revenu ↔ revenu), active ; aucune pour un transfert ou un ajustement. */
export function checkCategory(input: {
  type: TransactionType;
  category: { kind: CategoryKind; archived: boolean } | null;
}): TransactionRuleViolation | null {
  const { type, category } = input;
  if (!category) return null;
  if (type === 'TRANSFER' || type === 'ADJUSTMENT') return 'CATEGORY_NOT_ALLOWED';
  if ((type === 'INCOME') !== (category.kind === 'INCOME')) return 'CATEGORY_KIND_MISMATCH';
  if (category.archived) return 'CATEGORY_ARCHIVED';
  return null;
}

/**
 * Cycle de vie : BROUILLON → VALIDÉE → ANNULÉE (ou BROUILLON → ANNULÉE).
 * Seul un brouillon se modifie ou se supprime ; une écriture validée ne peut qu'être annulée.
 */
export const lifecycle = {
  canEdit: (status: TransactionStatus): TransactionRuleViolation | null => {
    return status === 'DRAFT' ? null : 'TRANSACTION_NOT_DRAFT';
  },
  canDelete: (status: TransactionStatus): TransactionRuleViolation | null => {
    return status === 'DRAFT' ? null : 'TRANSACTION_NOT_DRAFT';
  },
  canValidate: (status: TransactionStatus): TransactionRuleViolation | null => {
    return status === 'DRAFT' ? null : 'TRANSACTION_NOT_DRAFT';
  },
  canVoid: (status: TransactionStatus): TransactionRuleViolation | null => {
    return status === 'VOIDED' ? 'TRANSACTION_ALREADY_VOIDED' : null;
  },
};
