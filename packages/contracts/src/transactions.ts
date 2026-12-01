import { z } from 'zod';
import {
  TRANSACTION_DIRECTIONS,
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES,
  type TransactionDirection,
  type TransactionSource,
  type TransactionStatus,
  type TransactionType,
} from './enums.js';
import { businessDateSchema, decimalStringSchema, MAX_PAGE_SIZE } from './schemas.js';

/** Montant d'une transaction : toujours strictement positif, le sens est porté par `direction`. */
export const positiveAmountSchema = decimalStringSchema.refine(
  (value) => !value.startsWith('-') && /[1-9]/.test(value),
  'Le montant doit être strictement positif (le sens est indiqué séparément)',
);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();

/** Types saisissables un par un ; un transfert passe par sa propre route (deux écritures liées). */
export const SINGLE_TRANSACTION_TYPES = ['INCOME', 'EXPENSE', 'ADJUSTMENT'] as const;

export const createTransactionSchema = z
  .object({
    type: z.enum(SINGLE_TRANSACTION_TYPES),
    accountId: z.uuid(),
    date: businessDateSchema,
    description: z.string().trim().min(1).max(255),
    amount: positiveAmountSchema,
    /** Obligatoire pour un ajustement ; déduit du type sinon (revenu = entrée, dépense = sortie). */
    direction: z.enum(TRANSACTION_DIRECTIONS).optional(),
    categoryId: z.uuid().nullable().optional(),
    /** Client (revenu) ou fournisseur (dépense), facultatif. */
    counterpartyId: z.uuid().nullable().optional(),
    externalRef: optionalText(100),
    /** Valider dès la saisie (permission transactions:validate requise). */
    validate: z.boolean().default(false),
    /** Confirme la création malgré une transaction identique existante. */
    allowDuplicate: z.boolean().default(false),
  })
  .refine((value) => value.type !== 'ADJUSTMENT' || value.direction !== undefined, {
    path: ['direction'],
    error: 'Le sens est obligatoire pour un ajustement',
  })
  .refine((value) => value.type !== 'ADJUSTMENT' || !value.categoryId, {
    path: ['categoryId'],
    error: 'Un ajustement n’a pas de catégorie',
  });
export type CreateTransactionInput = z.input<typeof createTransactionSchema>;

/** Modification d'un brouillon. `version` protège contre l'écrasement d'une modification concurrente. */
export const updateTransactionSchema = z.object({
  version: z.number().int().min(1),
  accountId: z.uuid().optional(),
  date: businessDateSchema.optional(),
  description: z.string().trim().min(1).max(255).optional(),
  amount: positiveAmountSchema.optional(),
  direction: z.enum(TRANSACTION_DIRECTIONS).optional(),
  categoryId: z.uuid().nullable().optional(),
  counterpartyId: z.uuid().nullable().optional(),
  externalRef: optionalText(100),
});
export type UpdateTransactionInput = z.input<typeof updateTransactionSchema>;

export const createTransferSchema = z
  .object({
    fromAccountId: z.uuid(),
    toAccountId: z.uuid(),
    date: businessDateSchema,
    description: z.string().trim().min(1).max(255),
    /** Montant débité, dans la devise du compte de départ. */
    amount: positiveAmountSchema,
    /** Montant crédité, dans la devise du compte d'arrivée : obligatoire si les devises diffèrent. */
    toAmount: positiveAmountSchema.optional(),
    externalRef: optionalText(100),
    validate: z.boolean().default(false),
  })
  .refine((value) => value.fromAccountId !== value.toAccountId, {
    path: ['toAccountId'],
    error: 'Choisissez deux comptes différents',
  });
export type CreateTransferInput = z.input<typeof createTransferSchema>;

export const voidTransactionSchema = z.object({ reason: z.string().trim().min(3).max(255) });
export type VoidTransactionInput = z.input<typeof voidTransactionSchema>;

export const TRANSACTION_SORTS = ['date:desc', 'date:asc', 'amount:desc', 'amount:asc'] as const;

const optionalQuery = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

export const transactionQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(25),
  sort: z.enum(TRANSACTION_SORTS).default('date:desc'),
  /** Recherche dans le libellé et la référence externe. */
  q: optionalQuery(z.string().trim().max(100)),
  accountId: optionalQuery(z.uuid()),
  categoryId: optionalQuery(z.uuid()),
  type: optionalQuery(z.enum(TRANSACTION_TYPES)),
  status: optionalQuery(z.enum(TRANSACTION_STATUSES)),
  direction: optionalQuery(z.enum(TRANSACTION_DIRECTIONS)),
  dateFrom: optionalQuery(businessDateSchema),
  dateTo: optionalQuery(businessDateSchema),
  amountMin: optionalQuery(decimalStringSchema),
  amountMax: optionalQuery(decimalStringSchema),
  /** Transactions d'un lot d'import. */
  importBatchId: optionalQuery(z.uuid()),
});
export type TransactionQuery = z.input<typeof transactionQuerySchema>;

export interface TransactionDto {
  id: string;
  type: TransactionType;
  status: TransactionStatus;
  source: TransactionSource;
  /** Lot d'import d'origine, pour une transaction importée. */
  importBatchId: string | null;
  direction: TransactionDirection;
  date: string;
  description: string;
  amount: string;
  currency: string;
  account: { id: string; name: string };
  category: { id: string; name: string; color: string } | null;
  counterparty: { id: string; name: string } | null;
  /**
   * Document payé par cette transaction (paiement d'une facture). Une transaction liée n'est pas
   * recomptée dans le chiffre d'affaires ni dans les dépenses : le document l'est déjà (arbitrage A1).
   */
  document: { id: string; kind: 'INVOICE' | 'BILL'; reference: string | null } | null;
  externalRef: string | null;
  /** Pour un transfert : identifiant commun et compte de l'autre écriture. */
  transferGroupId: string | null;
  counterpartAccount: { id: string; name: string } | null;
  voidReason: string | null;
  validatedAt: string | null;
  voidedAt: string | null;
  version: number;
  createdAt: string;
}

export interface TransactionListDto {
  data: TransactionDto[];
  meta: { page: number; pageSize: number; total: number };
  /**
   * Entrées et sorties des transactions VALIDÉES filtrées, par devise (jamais additionnées entre
   * devises), hors transferts entre comptes sauf filtre explicite sur les transferts.
   */
  totals: { currency: string; in: string; out: string; net: string }[];
}

export interface TransactionHistoryEntryDto {
  id: string;
  action: string;
  actor: { id: string; fullName: string } | null;
  before: unknown;
  after: unknown;
  createdAt: string;
}
