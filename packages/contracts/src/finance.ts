import { z } from 'zod';
import { ISO_4217_CURRENCIES } from './currencies.js';
import {
  CATEGORY_KINDS,
  CategoryKind,
  FINANCIAL_ACCOUNT_TYPES,
  PNL_CLASSES,
  PnlClass,
} from './enums.js';
import { businessDateSchema, decimalStringSchema } from './schemas.js';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();

// ---------------------------------------------------------------------------
// Comptes financiers (§4.7)
// ---------------------------------------------------------------------------

const accountFields = {
  name: z.string().trim().min(1).max(100),
  type: z.enum(FINANCIAL_ACCOUNT_TYPES),
  institution: optionalText(120),
  currency: z.enum(ISO_4217_CURRENCIES),
  /** Solde à la date d'ouverture, en chaîne décimale (peut être négatif : découvert). */
  openingBalance: decimalStringSchema,
  openingBalanceDate: businessDateSchema,
  isActive: z.boolean(),
};

export const createFinancialAccountSchema = z.object({
  ...accountFields,
  institution: accountFields.institution,
  isActive: accountFields.isActive.default(true),
});
export type CreateFinancialAccountInput = z.input<typeof createFinancialAccountSchema>;

export const updateFinancialAccountSchema = z.object(accountFields).partial();
export type UpdateFinancialAccountInput = z.input<typeof updateFinancialAccountSchema>;

export interface FinancialAccountDto {
  id: string;
  name: string;
  type: (typeof FINANCIAL_ACCOUNT_TYPES)[number];
  institution: string | null;
  currency: string;
  openingBalance: string;
  openingBalanceDate: string;
  /** Solde à ce jour = solde initial + entrées − sorties validées (de la date du solde initial à aujourd'hui). */
  balance: string;
  /**
   * Le compte a des transactions (hors annulées) : sa devise est alors figée et la date du solde
   * initial ne peut pas dépasser la première transaction.
   */
  hasTransactions: boolean;
  isActive: boolean;
  createdAt: string;
}

/** Trésorerie disponible : somme des comptes actifs, convertie dans la devise de base. */
export interface TreasurySummaryDto {
  baseCurrency: string;
  /** Date de valeur des taux utilisés (aujourd'hui dans le fuseau de l'organisation). */
  asOf: string;
  /** Total des montants convertibles. Null si aucun compte actif. */
  total: string | null;
  byCurrency: {
    currency: string;
    amount: string;
    accountCount: number;
    /** Montant converti en devise de base, ou null si aucun taux n'est disponible. */
    converted: string | null;
    rate: string | null;
    rateDate: string | null;
  }[];
  /** Devises exclues du total faute de taux : le total est alors incomplet. */
  unconvertedCurrencies: string[];
}

// ---------------------------------------------------------------------------
// Catégories (§4.8) et classement dans le compte de résultat (arbitrage A4)
// ---------------------------------------------------------------------------

/** Classements autorisés selon la nature de la catégorie. */
export const PNL_CLASSES_BY_KIND: Readonly<Record<CategoryKind, readonly PnlClass[]>> = {
  [CategoryKind.INCOME]: [PnlClass.REVENUE, PnlClass.FINANCIAL, PnlClass.OTHER],
  [CategoryKind.EXPENSE]: [
    PnlClass.COST_OF_SALES,
    PnlClass.OPERATING_EXPENSE,
    PnlClass.FINANCIAL,
    PnlClass.TAX,
    PnlClass.OTHER,
  ],
};

export function isPnlClassAllowed(kind: CategoryKind, pnlClass: PnlClass): boolean {
  return PNL_CLASSES_BY_KIND[kind].includes(pnlClass);
}

export const CATEGORY_COLORS = [
  '#2563eb',
  '#0891b2',
  '#059669',
  '#65a30d',
  '#ca8a04',
  '#ea580c',
  '#dc2626',
  '#db2777',
  '#9333ea',
  '#475569',
] as const;

const colorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Couleur hexadécimale attendue (#RRGGBB)')
  .transform((value) => value.toLowerCase());

export const createCategorySchema = z
  .object({
    kind: z.enum(CATEGORY_KINDS),
    name: z.string().trim().min(1).max(80),
    pnlClass: z.enum(PNL_CLASSES),
    parentId: z.uuid().nullable().optional(),
    color: colorSchema.default(CATEGORY_COLORS[0]),
  })
  .refine((value) => isPnlClassAllowed(value.kind, value.pnlClass), {
    path: ['pnlClass'],
    error: 'Classement incompatible avec la nature de la catégorie',
  });
export type CreateCategoryInput = z.input<typeof createCategorySchema>;

/** La nature (revenu/dépense) ne change pas après création. */
export const updateCategorySchema = z
  .object({
    name: z.string().trim().min(1).max(80),
    pnlClass: z.enum(PNL_CLASSES),
    parentId: z.uuid().nullable(),
    color: colorSchema,
    archived: z.boolean(),
  })
  .partial();
export type UpdateCategoryInput = z.input<typeof updateCategorySchema>;

export interface CategoryDto {
  id: string;
  kind: CategoryKind;
  name: string;
  pnlClass: PnlClass;
  parentId: string | null;
  color: string;
  isSystem: boolean;
  archived: boolean;
}

// ---------------------------------------------------------------------------
// Taux de change (§10) — saisis manuellement au MVP (décision D9)
// ---------------------------------------------------------------------------

/** Taux : chaîne décimale strictement positive, au plus 8 décimales (NUMERIC(19,8)). */
export const rateStringSchema = z
  .string()
  .regex(/^\d{1,11}(\.\d{1,8})?$/, 'Taux décimal invalide (au plus 8 décimales)')
  .refine((value) => /[1-9]/.test(value), 'Le taux doit être strictement positif');

/** 1 unité de `currency` = `rate` unités de la devise de base de l'organisation. */
export const createExchangeRateSchema = z.object({
  currency: z.enum(ISO_4217_CURRENCIES),
  rate: rateStringSchema,
  rateDate: businessDateSchema,
});
export type CreateExchangeRateInput = z.input<typeof createExchangeRateSchema>;

export interface ExchangeRateDto {
  id: string;
  currency: string;
  baseCurrency: string;
  rate: string;
  rateDate: string;
  source: 'MANUAL';
  createdAt: string;
}
