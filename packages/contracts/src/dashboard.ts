import { z } from 'zod';
import { businessDateSchema } from './schemas.js';

// ---------------------------------------------------------------------------
// Tableau de bord (§4.3, §5) — définitions dans docs/kpi-definitions.md
// ---------------------------------------------------------------------------

export const DASHBOARD_PERIODS = [
  'today',
  'week',
  'month',
  'quarter',
  'year',
  'fiscalYear',
  'custom',
] as const;
export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number];

/** Plus longue période personnalisée acceptée (en jours), pour borner le coût du calcul. */
export const MAX_CUSTOM_PERIOD_DAYS = 3 * 366;

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export const dashboardQuerySchema = z
  .object({
    period: z.enum(DASHBOARD_PERIODS).default('month'),
    from: z.preprocess((v) => (v === '' ? undefined : v), businessDateSchema.optional()),
    to: z.preprocess((v) => (v === '' ? undefined : v), businessDateSchema.optional()),
    compare: z.enum(['previous', 'none']).default('previous'),
  })
  .refine((q) => q.period !== 'custom' || (q.from !== undefined && q.to !== undefined), {
    path: ['from'],
    error: 'Une période personnalisée exige une date de début et une date de fin',
  })
  .refine((q) => q.period !== 'custom' || !q.from || !q.to || q.to >= q.from, {
    path: ['to'],
    error: 'La date de fin doit suivre la date de début',
  })
  .refine(
    (q) =>
      q.period !== 'custom' ||
      !q.from ||
      !q.to ||
      daysBetween(q.from, q.to) < MAX_CUSTOM_PERIOD_DAYS,
    { path: ['to'], error: 'Période trop longue (3 ans au plus)' },
  );
export type DashboardQuery = z.input<typeof dashboardQuerySchema>;

/** Granularité des séries : jour (≤ 31 jours), semaine (≤ 92 jours), sinon mois. */
export const DASHBOARD_GRANULARITIES = ['day', 'week', 'month'] as const;
export type DashboardGranularity = (typeof DASHBOARD_GRANULARITIES)[number];

export const KPI_KEYS = [
  'revenue',
  'revenueGrowth',
  'expenses',
  'grossProfit',
  'operatingProfit',
  'netProfit',
  'grossMargin',
  'netMargin',
  'cashAvailable',
  'cashIn',
  'cashOut',
  'netCashFlow',
  'receivables',
  'payables',
  'workingCapital',
  'liquidityRatio',
] as const;
export type KpiKey = (typeof KPI_KEYS)[number];

/** Raison pour laquelle un indicateur n'est pas calculable (« données insuffisantes »). */
export const KPI_UNAVAILABLE_REASONS = [
  'NO_REVENUE',
  'NO_PREVIOUS_REVENUE',
  'NO_COST_OF_SALES',
  'NO_ACCOUNT',
  'NOT_SUPPORTED',
] as const;
export type KpiUnavailableReason = (typeof KPI_UNAVAILABLE_REASONS)[number];

export interface KpiDto {
  key: KpiKey;
  /** `money` : montant en devise de base ; `ratio` : fraction décimale (0.25 = 25 %). */
  unit: 'money' | 'ratio';
  /** `period` : flux sur la période ; `snapshot` : valeur à une date (fin de période ou aujourd'hui). */
  kind: 'period' | 'snapshot';
  value: string | null;
  unavailableReason: KpiUnavailableReason | null;
  previous: string | null;
  /**
   * Variation vs la période précédente : relative (fraction) pour un montant, en points (fraction)
   * pour un ratio. Null si non comparable (pas de comparaison, ou précédent nul / indisponible).
   */
  change: string | null;
  /** Une hausse est-elle favorable ? Sert à colorer la variation. */
  higherIsBetter: boolean;
  /** Date de la valeur pour un indicateur `snapshot`. */
  asOf: string | null;
  /** Vrai si des montants dans une devise sans taux ont été exclus. */
  incomplete: boolean;
}

export interface DashboardBucketDto {
  /** Premier jour du regroupement (AAAA-MM-JJ). */
  start: string;
  end: string;
  revenue: string;
  expenses: string;
  /** Trésorerie en fin de regroupement (null au-delà d'aujourd'hui ou sans compte). */
  cash: string | null;
  /** Entrées et sorties de trésorerie du regroupement (TTC, hors transferts). */
  cashIn: string;
  cashOut: string;
}

export interface DashboardBreakdownRowDto {
  /** Identifiant de la catégorie ou du client ; null pour « non catégorisé » / « sans client » / « autres ». */
  id: string | null;
  /** `item` : entité nommée ; `none` : non renseigné ; `other` : regroupement des suivants. */
  type: 'item' | 'none' | 'other';
  name: string | null;
  color: string | null;
  amount: string;
}

export interface OutstandingDto {
  total: string;
  overdue: string;
  overdueCount: number;
}

export interface DashboardDto {
  baseCurrency: string;
  period: { key: DashboardPeriod; from: string; to: string };
  previous: { from: string; to: string } | null;
  granularity: DashboardGranularity;
  today: string;
  kpis: KpiDto[];
  series: DashboardBucketDto[];
  expensesByCategory: DashboardBreakdownRowDto[];
  revenueByCustomer: DashboardBreakdownRowDto[];
  receivables: OutstandingDto;
  payables: OutstandingDto;
  /** Devises exclues faute de taux de change à la date des montants. */
  unconvertedCurrencies: string[];
  /** Une catégorie de coût direct est-elle utilisée sur la période ? (arbitrage A4) */
  hasCostOfSales: boolean;
  /** Compte de résultat de la période (HT) : produits et dépenses par classement. */
  pnl: {
    revenue: string;
    otherIncome: string;
    expenses: Record<
      'COST_OF_SALES' | 'OPERATING_EXPENSE' | 'FINANCIAL' | 'TAX' | 'OTHER' | 'NONE',
      string
    >;
  };
}
