import { z } from 'zod';
import { ISO_4217_CURRENCIES } from './currencies.js';

/**
 * Montant transporté sous forme de chaîne décimale (jamais un nombre JSON),
 * au plus 4 décimales, compatible NUMERIC(19,4). Ex. « 1234.50 », « -12 ».
 */
export const decimalStringSchema = z
  .string()
  .regex(
    /^-?\d{1,15}(\.\d{1,4})?$/,
    'Montant décimal invalide (au plus 15 chiffres et 4 décimales)',
  );

export const currencySchema = z.enum(ISO_4217_CURRENCIES);

export const moneySchema = z.object({
  amount: decimalStringSchema,
  currency: currencySchema,
});
export type MoneyDto = z.infer<typeof moneySchema>;

/** Date métier sans heure (AAAA-MM-JJ), interprétée dans le fuseau de l'organisation. */
export const businessDateSchema = z.iso.date();

export const uuidSchema = z.uuid();

export const MAX_PAGE_SIZE = 100;

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(25),
});
export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

/** Erreur API au format RFC 9457 (application/problem+json). */
export const problemDetailsSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int(),
  code: z.string(),
  detail: z.string().optional(),
  instance: z.string().optional(),
  requestId: z.string().optional(),
  errors: z.array(z.object({ path: z.string(), message: z.string(), code: z.string() })).optional(),
});
export type ProblemDetails = z.infer<typeof problemDetailsSchema>;

export const dependencyStatusSchema = z.enum(['up', 'down']);

export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  version: z.string(),
  uptimeSeconds: z.number().nonnegative(),
  checks: z.object({
    database: dependencyStatusSchema,
    redis: dependencyStatusSchema,
  }),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;
