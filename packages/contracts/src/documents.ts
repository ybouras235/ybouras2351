import { z } from 'zod';
import { ISO_4217_CURRENCIES } from './currencies.js';
import { businessDateSchema, decimalStringSchema, MAX_PAGE_SIZE } from './schemas.js';
import { positiveAmountSchema } from './transactions.js';

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((value) => (value === '' ? null : value))
    .nullable()
    .optional();

const optionalQuery = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' ? undefined : value), schema.optional());

// ---------------------------------------------------------------------------
// Tiers : clients et fournisseurs (§4.9, §4.10)
// ---------------------------------------------------------------------------

export const COUNTERPARTY_KINDS = ['CUSTOMER', 'SUPPLIER'] as const;
export type CounterpartyKind = (typeof COUNTERPARTY_KINDS)[number];

const counterpartyFields = {
  name: z.string().trim().min(1).max(200),
  contactName: optionalText(120),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .transform((value) => (value === '' ? null : value))
    .pipe(z.email().nullable())
    .nullable()
    .optional(),
  phone: optionalText(30),
  address: optionalText(500),
  /** Identifiant fiscal (ICE au Maroc). */
  taxId: optionalText(50),
  /** Délai de paiement en jours : sert à proposer l'échéance des documents. */
  paymentTermsDays: z.number().int().min(0).max(365).nullable().optional(),
  notes: optionalText(2000),
};

export const createCounterpartySchema = z.object({
  kind: z.enum(COUNTERPARTY_KINDS),
  ...counterpartyFields,
});
export type CreateCounterpartyInput = z.input<typeof createCounterpartySchema>;

export const updateCounterpartySchema = z
  .object({ ...counterpartyFields, archived: z.boolean() })
  .partial();
export type UpdateCounterpartyInput = z.input<typeof updateCounterpartySchema>;

export const counterpartyQuerySchema = z.object({
  kind: optionalQuery(z.enum(COUNTERPARTY_KINDS)),
  q: optionalQuery(z.string().trim().max(100)),
  includeArchived: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
});

/** Montants par devise : jamais additionnés entre devises. */
export interface CurrencyAmountsDto {
  currency: string;
  /** Total TTC des documents émis (hors annulés). */
  billed: string;
  paid: string;
  remaining: string;
}

export interface CounterpartyDto {
  id: string;
  kind: CounterpartyKind;
  name: string;
  contactName: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  taxId: string | null;
  paymentTermsDays: number | null;
  notes: string | null;
  archived: boolean;
  stats: {
    amounts: CurrencyAmountsDto[];
    documentCount: number;
    overdueCount: number;
  };
}

// ---------------------------------------------------------------------------
// Documents : factures émises (revenus) et factures fournisseurs (dépenses) — §4.4, §4.5
// ---------------------------------------------------------------------------

/** INVOICE : facture émise à un client (revenu). BILL : facture d'un fournisseur (dépense). */
export const DOCUMENT_KINDS = ['INVOICE', 'BILL'] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];

/** Cycle de vie stocké. */
export const DOCUMENT_LIFECYCLES = ['DRAFT', 'ISSUED', 'CANCELLED'] as const;
export type DocumentLifecycle = (typeof DOCUMENT_LIFECYCLES)[number];

/** Statut affiché, calculé à partir du cycle de vie, des paiements validés et de l'échéance (arbitrage A6). */
export const DOCUMENT_STATUSES = [
  'DRAFT',
  'ISSUED',
  'PARTIALLY_PAID',
  'PAID',
  'OVERDUE',
  'CANCELLED',
] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

/** Taux de TVA en pourcentage, au plus 2 décimales (taux usuels au Maroc : 0, 7, 10, 14, 20). */
export const taxRateSchema = z
  .string()
  .regex(/^(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)$/, 'Taux de TVA invalide');
export const MOROCCAN_VAT_RATES = ['20', '14', '10', '7', '0'] as const;

const documentFields = {
  counterpartyId: z.uuid().nullable().optional(),
  reference: optionalText(60),
  issueDate: businessDateSchema,
  dueDate: businessDateSchema,
  currency: z.enum(ISO_4217_CURRENCIES),
  /** Montant hors taxes (HT). */
  subtotal: decimalStringSchema.refine(
    (value) => !value.startsWith('-'),
    'Le montant HT doit être positif',
  ),
  taxRate: taxRateSchema,
  categoryId: z.uuid().nullable().optional(),
  description: optionalText(500),
};

const dueAfterIssue = (value: { issueDate?: string | undefined; dueDate?: string | undefined }) =>
  !value.issueDate || !value.dueDate || value.dueDate >= value.issueDate;

export const createDocumentSchema = z
  .object({ kind: z.enum(DOCUMENT_KINDS), ...documentFields })
  .refine(dueAfterIssue, {
    path: ['dueDate'],
    error: 'L’échéance ne peut pas précéder la date d’émission',
  });
export type CreateDocumentInput = z.input<typeof createDocumentSchema>;

/** Modification : tous les champs d'un brouillon ; seuls l'échéance, la référence et la description une fois émis. */
export const updateDocumentSchema = z
  .object({ version: z.number().int().min(1), ...documentFields })
  .partial()
  .required({ version: true })
  .refine(dueAfterIssue, {
    path: ['dueDate'],
    error: 'L’échéance ne peut pas précéder la date d’émission',
  });
export type UpdateDocumentInput = z.input<typeof updateDocumentSchema>;

export const cancelDocumentSchema = z.object({ reason: z.string().trim().min(3).max(255) });

/** Paiement partiel ou total : crée la transaction correspondante sur le compte choisi. */
export const createPaymentSchema = z.object({
  accountId: z.uuid(),
  date: businessDateSchema,
  amount: positiveAmountSchema,
  validate: z.boolean().default(false),
});
export type CreatePaymentInput = z.input<typeof createPaymentSchema>;

export const DOCUMENT_SORTS = [
  'issueDate:desc',
  'issueDate:asc',
  'dueDate:asc',
  'dueDate:desc',
  'total:desc',
  'total:asc',
] as const;

export const documentQuerySchema = z.object({
  kind: optionalQuery(z.enum(DOCUMENT_KINDS)),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(25),
  sort: z.enum(DOCUMENT_SORTS).default('issueDate:desc'),
  status: optionalQuery(z.enum(DOCUMENT_STATUSES)),
  counterpartyId: optionalQuery(z.uuid()),
  categoryId: optionalQuery(z.uuid()),
  q: optionalQuery(z.string().trim().max(100)),
  dateFrom: optionalQuery(businessDateSchema),
  dateTo: optionalQuery(businessDateSchema),
});
export type DocumentQuery = z.input<typeof documentQuerySchema>;

export interface PaymentDto {
  id: string;
  date: string;
  amount: string;
  transaction: {
    id: string;
    status: 'DRAFT' | 'VALIDATED' | 'VOIDED';
    account: { id: string; name: string };
  };
}

export interface DocumentDto {
  id: string;
  kind: DocumentKind;
  reference: string | null;
  counterparty: { id: string; name: string } | null;
  issueDate: string;
  dueDate: string;
  currency: string;
  subtotal: string;
  taxRate: string;
  taxAmount: string;
  total: string;
  /** Somme des paiements dont la transaction est validée. */
  paidAmount: string;
  remaining: string;
  category: { id: string; name: string; color: string } | null;
  description: string | null;
  lifecycle: DocumentLifecycle;
  status: DocumentStatus;
  /** Jours de retard (0 si non échu ou soldé). */
  overdueDays: number;
  cancelReason: string | null;
  version: number;
  createdAt: string;
  /** Présents dans le détail uniquement. */
  payments?: PaymentDto[];
}

export interface DocumentListDto {
  data: DocumentDto[];
  meta: { page: number; pageSize: number; total: number };
  /** Documents émis (hors brouillons et annulés) correspondant aux filtres, par devise. */
  totals: CurrencyAmountsDto[];
}
