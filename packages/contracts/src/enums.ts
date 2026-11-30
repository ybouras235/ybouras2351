/**
 * Énumérations métier partagées entre l'API et le frontend.
 * Les valeurs sont stables : elles sont persistées en base et exposées dans l'API.
 */

function values<const T extends Record<string, string>>(record: T): [T[keyof T], ...T[keyof T][]] {
  return Object.values(record) as [T[keyof T], ...T[keyof T][]];
}

export const Role = {
  OWNER: 'OWNER',
  ADMIN: 'ADMIN',
  FINANCE_MANAGER: 'FINANCE_MANAGER',
  ACCOUNTANT: 'ACCOUNTANT',
  ANALYST: 'ANALYST',
  VIEWER: 'VIEWER',
} as const;
export type Role = (typeof Role)[keyof typeof Role];
export const ROLES = values(Role);

export const FinancialAccountType = {
  BANK: 'BANK',
  CASH: 'CASH',
  CARD: 'CARD',
  SAVINGS: 'SAVINGS',
  OTHER: 'OTHER',
} as const;
export type FinancialAccountType = (typeof FinancialAccountType)[keyof typeof FinancialAccountType];
export const FINANCIAL_ACCOUNT_TYPES = values(FinancialAccountType);

export const TransactionType = {
  INCOME: 'INCOME',
  EXPENSE: 'EXPENSE',
  TRANSFER: 'TRANSFER',
  ADJUSTMENT: 'ADJUSTMENT',
} as const;
export type TransactionType = (typeof TransactionType)[keyof typeof TransactionType];
export const TRANSACTION_TYPES = values(TransactionType);

export const TransactionDirection = { IN: 'IN', OUT: 'OUT' } as const;
export type TransactionDirection = (typeof TransactionDirection)[keyof typeof TransactionDirection];
export const TRANSACTION_DIRECTIONS = values(TransactionDirection);

export const TransactionStatus = {
  DRAFT: 'DRAFT',
  VALIDATED: 'VALIDATED',
  VOIDED: 'VOIDED',
} as const;
export type TransactionStatus = (typeof TransactionStatus)[keyof typeof TransactionStatus];
export const TRANSACTION_STATUSES = values(TransactionStatus);

export const TransactionSource = {
  MANUAL: 'MANUAL',
  IMPORT: 'IMPORT',
  INTEGRATION: 'INTEGRATION',
} as const;
export type TransactionSource = (typeof TransactionSource)[keyof typeof TransactionSource];
export const TRANSACTION_SOURCES = values(TransactionSource);

export const CategoryKind = { INCOME: 'INCOME', EXPENSE: 'EXPENSE' } as const;
export type CategoryKind = (typeof CategoryKind)[keyof typeof CategoryKind];
export const CATEGORY_KINDS = values(CategoryKind);

/** Classement d'une catégorie dans le compte de résultat (cf. arbitrage A4). */
export const PnlClass = {
  REVENUE: 'REVENUE',
  COST_OF_SALES: 'COST_OF_SALES',
  OPERATING_EXPENSE: 'OPERATING_EXPENSE',
  FINANCIAL: 'FINANCIAL',
  TAX: 'TAX',
  OTHER: 'OTHER',
} as const;
export type PnlClass = (typeof PnlClass)[keyof typeof PnlClass];
export const PNL_CLASSES = values(PnlClass);

export const Locale = { FR: 'fr', EN: 'en', AR: 'ar' } as const;
export type Locale = (typeof Locale)[keyof typeof Locale];
export const LOCALES = values(Locale);
export const DEFAULT_LOCALE: Locale = Locale.FR;
export const RTL_LOCALES: readonly Locale[] = [Locale.AR];

export const DEFAULT_CURRENCY = 'MAD';
export const DEFAULT_TIMEZONE = 'Africa/Casablanca';
export const DEFAULT_COUNTRY = 'MA';
