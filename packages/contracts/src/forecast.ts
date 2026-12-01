import { z } from 'zod';
import { businessDateSchema } from './schemas.js';

// ---------------------------------------------------------------------------
// Prévision de trésorerie (§4.15)
// ---------------------------------------------------------------------------

export const FORECAST_HORIZONS = ['30', '60', '90', 'custom'] as const;
export const MAX_FORECAST_DAYS = 365;
export const FORECAST_SCENARIOS = ['optimistic', 'central', 'prudent'] as const;
export type ForecastScenario = (typeof FORECAST_SCENARIOS)[number];

export const forecastQuerySchema = z
  .object({
    horizon: z.enum(FORECAST_HORIZONS).default('90'),
    to: z.preprocess((v) => (v === '' ? undefined : v), businessDateSchema.optional()),
  })
  .refine((q) => q.horizon !== 'custom' || q.to !== undefined, {
    path: ['to'],
    error: 'Indiquez la date de fin de la prévision',
  });

/** Nature d'un montant de la prévision : réel (soldes), échéance connue, ou estimation. */
export type ForecastSource = 'actual' | 'known' | 'estimated';

export interface ForecastKnownItemDto {
  date: string;
  /** Date d'échéance d'origine (différente de `date` si elle est dépassée ou décalée). */
  dueDate: string;
  kind: 'receivable' | 'payable' | 'scheduled';
  label: string;
  counterparty: string | null;
  currency: string;
  amount: string;
  /** Montant converti en devise de base, signé (+ entrée, − sortie). */
  converted: string;
  overdue: boolean;
}

export interface ForecastScenarioDto {
  key: ForecastScenario;
  knownIn: string;
  knownOut: string;
  estimatedIn: string;
  estimatedOut: string;
  endBalance: string;
  minBalance: string;
  minDate: string;
  /** Premier jour où le solde passe sous le seuil d'alerte (ou sous zéro sans seuil). */
  lowBalanceDate: string | null;
}

export interface ForecastPointDto {
  date: string;
  /** Solde réel (historique), null pour une date future. */
  actual: string | null;
  optimistic: string | null;
  central: string | null;
  prudent: string | null;
}

export interface ForecastDto {
  baseCurrency: string;
  today: string;
  to: string;
  startBalance: string | null;
  threshold: string | null;
  /** Base des estimations : flux moyens quotidiens non rattachés observés sur la période. */
  estimateBasis: { from: string; to: string; dailyIn: string; dailyOut: string };
  scenarios: ForecastScenarioDto[];
  points: ForecastPointDto[];
  knownItems: ForecastKnownItemDto[];
  unconvertedCurrencies: string[];
}

// ---------------------------------------------------------------------------
// Rapports financiers (§4.16)
// ---------------------------------------------------------------------------

export const REPORT_TYPES = [
  'summary',
  'revenueByPeriod',
  'expensesByPeriod',
  'expensesByCategory',
  'profitAndLoss',
  'receivables',
  'payables',
  'budgetVsActual',
  'cashFlow',
] as const;
export type ReportType = (typeof REPORT_TYPES)[number];
export const REPORT_FORMATS = ['json', 'pdf', 'csv', 'xlsx'] as const;
export type ReportFormat = (typeof REPORT_FORMATS)[number];

export type ReportCell =
  | { kind: 'text'; value: string | null }
  | { kind: 'amount'; value: string | null }
  | { kind: 'ratio'; value: string | null }
  | { kind: 'date'; value: string | null }
  | { kind: 'integer'; value: number | null };

export interface ReportSectionDto {
  title: string;
  columns: string[];
  rows: ReportCell[][];
  /** Ligne de total, mise en évidence. */
  total: ReportCell[] | null;
}

export interface ReportDto {
  type: ReportType;
  title: string;
  organization: string;
  /** Période couverte, ou « au JJ/MM/AAAA » pour une situation. */
  periodLabel: string;
  currency: string;
  generatedAt: string;
  sections: ReportSectionDto[];
  notes: string[];
}

export const reportQuerySchema = z
  .object({
    period: z
      .enum(['today', 'week', 'month', 'quarter', 'year', 'fiscalYear', 'custom'])
      .default('month'),
    from: z.preprocess((v) => (v === '' ? undefined : v), businessDateSchema.optional()),
    to: z.preprocess((v) => (v === '' ? undefined : v), businessDateSchema.optional()),
    budgetId: z.preprocess((v) => (v === '' ? undefined : v), z.uuid().optional()),
    format: z.enum(REPORT_FORMATS).default('json'),
    locale: z.enum(['fr', 'en', 'ar']).default('fr'),
  })
  .refine(
    (q) => q.period !== 'custom' || (q.from !== undefined && q.to !== undefined && q.to >= q.from),
    {
      path: ['from'],
      error: 'Période personnalisée incomplète',
    },
  );
