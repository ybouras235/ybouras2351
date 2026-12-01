import { z } from 'zod';
import { type CurrencyAmountsDto } from './documents.js';

// ---------------------------------------------------------------------------
// Créances (balance âgée, §4.11) et dettes fournisseurs (échéancier, §4.12)
// ---------------------------------------------------------------------------

/** Tranches d'ancienneté : jours écoulés depuis l'échéance (CDC §4.11). */
export const AGING_BUCKETS = ['notDue', 'd1to30', 'd31to60', 'd61to90', 'over90'] as const;
export type AgingBucket = (typeof AGING_BUCKETS)[number];

/** Échéancier : jours restant avant l'échéance (paiements à venir, §4.12). */
export const SCHEDULE_BUCKETS = ['overdue', 'next7', 'd8to30', 'd31to60', 'later'] as const;
export type ScheduleBucket = (typeof SCHEDULE_BUCKETS)[number];

export const outstandingQuerySchema = z.object({
  kind: z.enum(['INVOICE', 'BILL']).default('INVOICE'),
});

export interface BucketTotalDto<K extends string> {
  key: K;
  /** Montants restant dus par devise (TTC), jamais additionnés entre devises. */
  amounts: { currency: string; amount: string }[];
  /** Total converti en devise de base au taux du jour (montants sans taux exclus). */
  converted: string;
  count: number;
}

export interface OutstandingDocumentDto {
  id: string;
  reference: string | null;
  counterparty: { id: string; name: string } | null;
  issueDate: string;
  dueDate: string;
  currency: string;
  total: string;
  remaining: string;
  /** Jours de retard (> 0) ou jours avant l'échéance (≤ 0, en négatif). */
  daysPastDue: number;
  aging: AgingBucket;
  schedule: ScheduleBucket;
}

export interface OutstandingCounterpartyDto {
  counterparty: { id: string; name: string } | null;
  /** Restant dû converti par tranche d'ancienneté, et total. */
  buckets: Record<AgingBucket, string>;
  total: string;
  amounts: CurrencyAmountsDto[];
  count: number;
}

export interface AgedBalanceDto {
  kind: 'INVOICE' | 'BILL';
  asOf: string;
  baseCurrency: string;
  total: string;
  aging: BucketTotalDto<AgingBucket>[];
  schedule: BucketTotalDto<ScheduleBucket>[];
  byCounterparty: OutstandingCounterpartyDto[];
  documents: OutstandingDocumentDto[];
  unconvertedCurrencies: string[];
}
