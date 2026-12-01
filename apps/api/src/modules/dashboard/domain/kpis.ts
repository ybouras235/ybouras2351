import { type KpiDto, type KpiKey, type KpiUnavailableReason } from '@financepilot/contracts';
import { Decimal, Money, RoundingMode } from '@financepilot/money';

/** Classement des dépenses dans le compte de résultat ; NONE = dépense non catégorisée. */
export const EXPENSE_CLASSES = [
  'COST_OF_SALES',
  'OPERATING_EXPENSE',
  'FINANCIAL',
  'TAX',
  'OTHER',
  'NONE',
] as const;
export type ExpenseClass = (typeof EXPENSE_CLASSES)[number];

/** Montants d'une période, déjà convertis en devise de base. */
export interface PeriodFigures {
  /** Produits de catégorie REVENUE ou non catégorisés (base engagement, HT). */
  revenue: Money;
  /** Produits financiers et autres produits : dans le résultat net, pas dans le CA. */
  otherIncome: Money;
  expenses: Record<ExpenseClass, Money>;
  /** Trésorerie en fin de période (null sans compte actif). */
  cashEnd: Money | null;
  cashIn: Money;
  cashOut: Money;
  /** Montants exclus faute de taux, par famille d'indicateurs. */
  incomplete: { result: boolean; flows: boolean; cashEnd: boolean };
}

/** Situation à aujourd'hui : créances, dettes et trésorerie (non comparées). */
export interface Snapshot {
  asOf: string;
  receivables: Money;
  payables: Money;
  cash: Money | null;
  incomplete: boolean;
}

const RATIO_SCALE = 4;

function ratio(numerator: Money, denominator: Money): string {
  return numerator.amount
    .div(denominator.amount)
    .toDecimalPlaces(RATIO_SCALE, RoundingMode.HALF_UP)
    .toFixed(RATIO_SCALE);
}

export function totalExpenses(figures: PeriodFigures): Money {
  return Object.values(figures.expenses).reduce((acc, value) => acc.plus(value));
}

interface Computed {
  value: Money | string | null;
  reason: KpiUnavailableReason | null;
}

const ok = (value: Money | string): Computed => ({ value, reason: null });
const none = (reason: KpiUnavailableReason): Computed => ({ value: null, reason });

/** Formules du résultat (docs/kpi-definitions.md), pour une période. */
export function resultFigures(
  f: PeriodFigures,
): Record<
  | 'revenue'
  | 'expenses'
  | 'grossProfit'
  | 'operatingProfit'
  | 'netProfit'
  | 'grossMargin'
  | 'netMargin',
  Computed
> {
  const expenses = totalExpenses(f);
  const hasCostOfSales = !f.expenses.COST_OF_SALES.isZero();
  const gross = hasCostOfSales ? f.revenue.minus(f.expenses.COST_OF_SALES) : null;
  // Les dépenses non catégorisées sont traitées comme des charges opérationnelles.
  const operating = gross?.minus(f.expenses.OPERATING_EXPENSE).minus(f.expenses.NONE) ?? null;
  const net = f.revenue.plus(f.otherIncome).minus(expenses);
  const hasRevenue = f.revenue.isPositive();
  return {
    revenue: ok(f.revenue),
    expenses: ok(expenses),
    grossProfit: gross ? ok(gross) : none('NO_COST_OF_SALES'),
    operatingProfit: operating ? ok(operating) : none('NO_COST_OF_SALES'),
    netProfit: ok(net),
    grossMargin: !gross
      ? none('NO_COST_OF_SALES')
      : hasRevenue
        ? ok(ratio(gross, f.revenue))
        : none('NO_REVENUE'),
    netMargin: hasRevenue ? ok(ratio(net, f.revenue)) : none('NO_REVENUE'),
  };
}

function flowFigures(
  f: PeriodFigures,
): Record<'cashAvailable' | 'cashIn' | 'cashOut' | 'netCashFlow', Computed> {
  return {
    cashAvailable: f.cashEnd ? ok(f.cashEnd) : none('NO_ACCOUNT'),
    cashIn: ok(f.cashIn),
    cashOut: ok(f.cashOut),
    netCashFlow: ok(f.cashIn.minus(f.cashOut)),
  };
}

const text = (value: Money | string | null) =>
  value === null ? null : typeof value === 'string' ? value : value.round().toString();

function change(
  unit: 'money' | 'ratio',
  current: Computed,
  previous: Computed | null,
): string | null {
  if (!previous || current.value === null || previous.value === null) return null;
  if (unit === 'ratio') {
    return new Decimal(current.value as string)
      .minus(previous.value as string)
      .toFixed(RATIO_SCALE);
  }
  const cur = current.value as Money;
  const prev = previous.value as Money;
  if (prev.isZero()) return null;
  return cur.amount
    .minus(prev.amount)
    .div(prev.amount.abs())
    .toDecimalPlaces(RATIO_SCALE, RoundingMode.HALF_UP)
    .toFixed(RATIO_SCALE);
}

const DEFINITIONS: Record<
  KpiKey,
  {
    unit: 'money' | 'ratio';
    kind: 'period' | 'snapshot';
    higherIsBetter: boolean;
    family: 'result' | 'flows' | 'cashEnd' | 'snapshot';
  }
> = {
  revenue: { unit: 'money', kind: 'period', higherIsBetter: true, family: 'result' },
  revenueGrowth: { unit: 'ratio', kind: 'period', higherIsBetter: true, family: 'result' },
  expenses: { unit: 'money', kind: 'period', higherIsBetter: false, family: 'result' },
  grossProfit: { unit: 'money', kind: 'period', higherIsBetter: true, family: 'result' },
  operatingProfit: { unit: 'money', kind: 'period', higherIsBetter: true, family: 'result' },
  netProfit: { unit: 'money', kind: 'period', higherIsBetter: true, family: 'result' },
  grossMargin: { unit: 'ratio', kind: 'period', higherIsBetter: true, family: 'result' },
  netMargin: { unit: 'ratio', kind: 'period', higherIsBetter: true, family: 'result' },
  cashAvailable: { unit: 'money', kind: 'snapshot', higherIsBetter: true, family: 'cashEnd' },
  cashIn: { unit: 'money', kind: 'period', higherIsBetter: true, family: 'flows' },
  cashOut: { unit: 'money', kind: 'period', higherIsBetter: false, family: 'flows' },
  netCashFlow: { unit: 'money', kind: 'period', higherIsBetter: true, family: 'flows' },
  receivables: { unit: 'money', kind: 'snapshot', higherIsBetter: true, family: 'snapshot' },
  payables: { unit: 'money', kind: 'snapshot', higherIsBetter: false, family: 'snapshot' },
  workingCapital: { unit: 'money', kind: 'snapshot', higherIsBetter: true, family: 'snapshot' },
  liquidityRatio: { unit: 'ratio', kind: 'snapshot', higherIsBetter: true, family: 'snapshot' },
};

/**
 * Indicateurs du tableau de bord pour une période, comparés à la période précédente.
 * Une valeur non calculable est renvoyée à null avec sa raison, jamais à 0 (CDC §5).
 */
export function computeKpis(input: {
  current: PeriodFigures;
  previous: PeriodFigures | null;
  /** Date de la trésorerie de fin de période (fin de période ou aujourd'hui si plus tôt). */
  cashAsOf: string;
  previousCashAsOf: string | null;
  snapshot: Snapshot;
}): KpiDto[] {
  const { current, previous, snapshot } = input;
  const all = (f: PeriodFigures): Record<string, Computed> => ({
    ...resultFigures(f),
    ...flowFigures(f),
  });
  const cur = all(current);
  const prev = previous ? all(previous) : null;

  // Croissance du CA : (CA − CA précédent) ÷ CA précédent.
  const prevRevenue = previous?.revenue;
  cur.revenueGrowth =
    prevRevenue?.isPositive() === true
      ? ok(
          current.revenue.amount
            .minus(prevRevenue.amount)
            .div(prevRevenue.amount)
            .toDecimalPlaces(RATIO_SCALE, RoundingMode.HALF_UP)
            .toFixed(RATIO_SCALE),
        )
      : none('NO_PREVIOUS_REVENUE');

  cur.receivables = ok(snapshot.receivables);
  cur.payables = ok(snapshot.payables);
  cur.workingCapital = snapshot.cash
    ? ok(snapshot.cash.plus(snapshot.receivables).minus(snapshot.payables))
    : none('NO_ACCOUNT');
  cur.liquidityRatio = none('NOT_SUPPORTED');

  return (Object.keys(DEFINITIONS) as KpiKey[]).map((key) => {
    const def = DEFINITIONS[key];
    const computed = cur[key] ?? none('NOT_SUPPORTED');
    const comparable =
      def.family !== 'snapshot' && key !== 'revenueGrowth' ? (prev?.[key] ?? null) : null;
    const incomplete =
      def.family === 'snapshot'
        ? snapshot.incomplete
        : def.family === 'cashEnd'
          ? current.incomplete.cashEnd
          : def.family === 'flows'
            ? current.incomplete.flows
            : current.incomplete.result;
    return {
      key,
      unit: def.unit,
      kind: def.kind,
      value: text(computed.value),
      unavailableReason: computed.reason,
      previous: text(comparable?.value ?? null),
      change: change(def.unit, computed, comparable),
      higherIsBetter: def.higherIsBetter,
      asOf:
        def.kind === 'snapshot'
          ? def.family === 'cashEnd'
            ? input.cashAsOf
            : snapshot.asOf
          : null,
      incomplete,
    };
  });
}
