import { Money } from '@financepilot/money';
import { describe, expect, it } from 'vitest';
import { computeKpis, EXPENSE_CLASSES, type ExpenseClass, type PeriodFigures } from './kpis';

const mad = (value: string) => Money.of(value, 'MAD');

function figures(overrides: {
  revenue?: string;
  otherIncome?: string;
  expenses?: Partial<Record<ExpenseClass, string>>;
  cashEnd?: string | null;
  cashIn?: string;
  cashOut?: string;
}): PeriodFigures {
  return {
    revenue: mad(overrides.revenue ?? '0'),
    otherIncome: mad(overrides.otherIncome ?? '0'),
    expenses: Object.fromEntries(
      EXPENSE_CLASSES.map((c) => [c, mad(overrides.expenses?.[c] ?? '0')]),
    ) as Record<ExpenseClass, Money>,
    cashEnd: overrides.cashEnd === null ? null : mad(overrides.cashEnd ?? '0'),
    cashIn: mad(overrides.cashIn ?? '0'),
    cashOut: mad(overrides.cashOut ?? '0'),
    incomplete: { result: false, flows: false, cashEnd: false },
  };
}

const snapshot = {
  asOf: '2026-12-01',
  receivables: mad('30000'),
  payables: mad('12000'),
  cash: mad('50000'),
  incomplete: false,
};

const byKey = (kpis: ReturnType<typeof computeKpis>) =>
  Object.fromEntries(kpis.map((kpi) => [kpi.key, kpi]));

describe('computeKpis', () => {
  it('calcule le compte de résultat, les marges et la comparaison', () => {
    const kpis = byKey(
      computeKpis({
        current: figures({
          revenue: '100000',
          otherIncome: '500',
          expenses: {
            COST_OF_SALES: '40000',
            OPERATING_EXPENSE: '20000',
            NONE: '5000',
            TAX: '3000',
          },
          cashEnd: '50000',
          cashIn: '90000',
          cashOut: '70000',
        }),
        previous: figures({
          revenue: '80000',
          expenses: { COST_OF_SALES: '40000' },
          cashIn: '60000',
        }),
        cashAsOf: '2026-12-01',
        previousCashAsOf: '2026-11-30',
        snapshot,
      }),
    );
    expect(kpis.revenue).toMatchObject({
      value: '100000.00',
      previous: '80000.00',
      change: '0.2500',
    });
    expect(kpis.revenueGrowth).toMatchObject({ value: '0.2500', previous: null });
    expect(kpis.expenses?.value).toBe('68000.00');
    expect(kpis.grossProfit?.value).toBe('60000.00');
    // Les dépenses non catégorisées comptent comme charges opérationnelles.
    expect(kpis.operatingProfit?.value).toBe('35000.00');
    // Résultat net = CA + autres produits − toutes les dépenses.
    expect(kpis.netProfit?.value).toBe('32500.00');
    expect(kpis.grossMargin).toMatchObject({
      value: '0.6000',
      previous: '0.5000',
      change: '0.1000',
    });
    expect(kpis.netMargin?.value).toBe('0.3250');
    expect(kpis.netCashFlow?.value).toBe('20000.00');
    expect(kpis.cashIn?.change).toBe('0.5000');
    expect(kpis.cashOut?.change).toBeNull(); // précédent nul : variation non calculable
    expect(kpis.workingCapital).toMatchObject({
      value: '68000.00',
      asOf: '2026-12-01',
      previous: null,
    });
  });

  it('affiche « données insuffisantes » plutôt que zéro', () => {
    const kpis = byKey(
      computeKpis({
        current: figures({ expenses: { OPERATING_EXPENSE: '100' }, cashEnd: null }),
        previous: null,
        cashAsOf: '2026-12-01',
        previousCashAsOf: null,
        snapshot: { ...snapshot, cash: null },
      }),
    );
    expect(kpis.grossProfit).toMatchObject({ value: null, unavailableReason: 'NO_COST_OF_SALES' });
    expect(kpis.operatingProfit?.unavailableReason).toBe('NO_COST_OF_SALES');
    expect(kpis.netMargin).toMatchObject({ value: null, unavailableReason: 'NO_REVENUE' });
    expect(kpis.revenueGrowth?.unavailableReason).toBe('NO_PREVIOUS_REVENUE');
    expect(kpis.cashAvailable?.unavailableReason).toBe('NO_ACCOUNT');
    expect(kpis.workingCapital?.unavailableReason).toBe('NO_ACCOUNT');
    expect(kpis.liquidityRatio?.unavailableReason).toBe('NOT_SUPPORTED');
    expect(kpis.netProfit?.value).toBe('-100.00');
  });

  it('signale un indicateur incomplet (montants sans taux exclus)', () => {
    const current = figures({ revenue: '10' });
    current.incomplete.result = true;
    const kpis = byKey(
      computeKpis({ current, previous: null, cashAsOf: 'x', previousCashAsOf: null, snapshot }),
    );
    expect(kpis.revenue?.incomplete).toBe(true);
    expect(kpis.cashIn?.incomplete).toBe(false);
  });
});
