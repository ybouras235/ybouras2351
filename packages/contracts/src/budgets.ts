import { z } from 'zod';
import { decimalStringSchema } from './schemas.js';

// ---------------------------------------------------------------------------
// Budgets (§4.14)
// ---------------------------------------------------------------------------

export const BUDGET_PERIODICITIES = ['MONTHLY', 'QUARTERLY', 'YEARLY'] as const;
export type BudgetPeriodicity = (typeof BUDGET_PERIODICITIES)[number];
export const BUDGET_STATUSES = ['DRAFT', 'ACTIVE', 'ARCHIVED'] as const;
export type BudgetStatus = (typeof BUDGET_STATUSES)[number];

/** Nombre de périodes d'un budget : il couvre toujours 12 mois à partir de son premier mois. */
export const BUDGET_PERIOD_COUNT: Record<BudgetPeriodicity, number> = {
  MONTHLY: 12,
  QUARTERLY: 4,
  YEARLY: 1,
};

/** État d'une ligne : sous le seuil d'alerte, au-delà du seuil, ou dépassée (au-delà de 100 %). */
export const BUDGET_LINE_STATUSES = ['ON_TRACK', 'WARNING', 'OVER'] as const;
export type BudgetLineStatus = (typeof BUDGET_LINE_STATUSES)[number];

const firstOfMonth = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])-01$/, 'Le budget commence le 1er d’un mois');

export const createBudgetSchema = z.object({
  name: z.string().trim().min(1).max(120),
  periodicity: z.enum(BUDGET_PERIODICITIES),
  startDate: firstOfMonth,
  /** Seuil d'alerte en % du budget consommé (dépenses) ou réalisé (revenus). */
  alertThresholdPercent: z.number().int().min(50).max(100).default(90),
});
export type CreateBudgetInput = z.input<typeof createBudgetSchema>;

export const updateBudgetSchema = z.object({
  version: z.number().int().min(1),
  name: z.string().trim().min(1).max(120).optional(),
  alertThresholdPercent: z.number().int().min(50).max(100).optional(),
});

const budgetAmountSchema = decimalStringSchema.refine(
  (v) => !v.startsWith('-'),
  'Montant positif attendu',
);

export const budgetLinesSchema = z.object({
  version: z.number().int().min(1),
  lines: z
    .array(z.object({ categoryId: z.uuid(), amounts: z.array(budgetAmountSchema).min(1).max(12) }))
    .max(200)
    .refine(
      (lines) => new Set(lines.map((l) => l.categoryId)).size === lines.length,
      'Une catégorie apparaît deux fois',
    ),
});
export type BudgetLinesInput = z.input<typeof budgetLinesSchema>;

export interface BudgetPeriodDto {
  index: number;
  start: string;
  end: string;
}

export interface BudgetSummaryDto {
  id: string;
  name: string;
  periodicity: BudgetPeriodicity;
  startDate: string;
  endDate: string;
  status: BudgetStatus;
  alertThresholdPercent: number;
  currency: string;
  revisionOf: string | null;
  revisionNumber: number;
  version: number;
  /** Totaux des dépenses budgétées et réalisées à ce jour (devise de base). */
  expenseBudget: string;
  expenseActual: string;
  incomeBudget: string;
  incomeActual: string;
  /** Lignes en alerte sur la période en cours (budget actif). */
  alerts: number;
  createdAt: string;
}

export interface BudgetCellDto {
  budget: string;
  actual: string;
  /** Réel − budget. */
  variance: string;
  /** Réel ÷ budget (fraction), null si budget nul. */
  ratio: string | null;
  status: BudgetLineStatus;
}

export interface BudgetLineDto {
  category: {
    id: string;
    name: string;
    color: string;
    kind: 'INCOME' | 'EXPENSE';
    parentId: string | null;
  };
  /** Une cellule par période, puis le total. */
  periods: BudgetCellDto[];
  total: BudgetCellDto;
}

export interface BudgetDetailDto extends BudgetSummaryDto {
  periods: BudgetPeriodDto[];
  /** Index de la période en cours (null si aujourd'hui est hors du budget). */
  currentPeriod: number | null;
  lines: BudgetLineDto[];
  /** Totaux par période pour les revenus et les dépenses budgétés. */
  totals: { INCOME: BudgetCellDto[]; EXPENSE: BudgetCellDto[] };
  totalsAll: { INCOME: BudgetCellDto; EXPENSE: BudgetCellDto };
  unconvertedCurrencies: string[];
}

export interface BudgetAlertDto {
  budget: { id: string; name: string };
  category: { id: string; name: string; kind: 'INCOME' | 'EXPENSE' };
  period: BudgetPeriodDto;
  cell: BudgetCellDto;
}
