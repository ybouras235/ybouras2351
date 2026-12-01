import {
  BUDGET_PERIOD_COUNT,
  type BudgetCellDto,
  type BudgetLineStatus,
  type BudgetPeriodDto,
  type BudgetPeriodicity,
} from '@financepilot/contracts';
import { type Money, RoundingMode } from '@financepilot/money';

const MONTHS: Record<BudgetPeriodicity, number> = { MONTHLY: 1, QUARTERLY: 3, YEARLY: 12 };

const monthStart = (year: number, month: number) =>
  new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
const monthEnd = (year: number, month: number) =>
  new Date(Date.UTC(year, month + 1, 0)).toISOString().slice(0, 10);

/** Périodes d'un budget : 12 mois à partir de son premier jour, découpés selon la périodicité. */
export function budgetPeriods(
  startDate: string,
  periodicity: BudgetPeriodicity,
): BudgetPeriodDto[] {
  const [year, month] = startDate.split('-').map(Number) as [number, number];
  const step = MONTHS[periodicity];
  return Array.from({ length: BUDGET_PERIOD_COUNT[periodicity] }, (_, index) => ({
    index,
    start: monthStart(year, month - 1 + index * step),
    end: monthEnd(year, month - 1 + (index + 1) * step - 1),
  }));
}

export function periodIndexOf(periods: readonly BudgetPeriodDto[], date: string): number | null {
  return periods.find((p) => p.start <= date && date <= p.end)?.index ?? null;
}

/**
 * Compare le réel au budget d'une cellule.
 * - Dépense : OVER si le réel dépasse le budget, WARNING dès le seuil d'alerte atteint.
 * - Revenu : WARNING si la période est close et que le réel reste sous le seuil (objectif manqué) ;
 *   dépasser un objectif de revenu n'est jamais une alerte.
 */
export function compareCell(input: {
  kind: 'INCOME' | 'EXPENSE';
  budget: Money;
  actual: Money;
  thresholdPercent: number;
  periodClosed: boolean;
}): BudgetCellDto {
  const { kind, budget, actual } = input;
  const ratio = budget.isZero() ? null : actual.amount.div(budget.amount);
  const threshold = input.thresholdPercent / 100;
  let status: BudgetLineStatus = 'ON_TRACK';
  if (kind === 'EXPENSE') {
    if (actual.greaterThan(budget)) status = 'OVER';
    else if (ratio?.greaterThanOrEqualTo(threshold) && !actual.isZero()) status = 'WARNING';
  } else if (input.periodClosed && !budget.isZero() && ratio?.lessThan(threshold)) {
    status = 'WARNING';
  }
  return {
    budget: budget.round().toString(),
    actual: actual.round().toString(),
    variance: actual.minus(budget).round().toString(),
    ratio: ratio === null ? null : ratio.toDecimalPlaces(4, RoundingMode.HALF_UP).toFixed(4),
    status,
  };
}

export type BudgetRuleViolation =
  'BUDGET_NOT_DRAFT' | 'BUDGET_NOT_ACTIVE' | 'BUDGET_PERIODS_MISMATCH' | 'BUDGET_PARENT_AND_CHILD';

/** Une catégorie et sa sous-catégorie ne peuvent pas être budgétées ensemble (double compte du réel). */
export function checkLineCategories(
  categories: readonly { id: string; parentId: string | null }[],
): BudgetRuleViolation | null {
  const ids = new Set(categories.map((c) => c.id));
  return categories.some((c) => c.parentId !== null && ids.has(c.parentId))
    ? 'BUDGET_PARENT_AND_CHILD'
    : null;
}
