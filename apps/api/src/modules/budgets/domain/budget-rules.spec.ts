import { Money } from '@financepilot/money';
import { describe, expect, it } from 'vitest';
import { budgetPeriods, checkLineCategories, compareCell, periodIndexOf } from './budget-rules';

const mad = (v: string) => Money.of(v, 'MAD');

describe('périodes d’un budget', () => {
  it('12 mois, 4 trimestres ou 1 an, à partir de n’importe quel mois', () => {
    const monthly = budgetPeriods('2026-07-01', 'MONTHLY');
    expect(monthly).toHaveLength(12);
    expect(monthly[7]).toEqual({ index: 7, start: '2027-02-01', end: '2027-02-28' });
    expect(budgetPeriods('2026-01-01', 'QUARTERLY').map((p) => [p.start, p.end])).toEqual([
      ['2026-01-01', '2026-03-31'],
      ['2026-04-01', '2026-06-30'],
      ['2026-07-01', '2026-09-30'],
      ['2026-10-01', '2026-12-31'],
    ]);
    expect(budgetPeriods('2026-07-01', 'YEARLY')).toEqual([
      { index: 0, start: '2026-07-01', end: '2027-06-30' },
    ]);
    expect(periodIndexOf(monthly, '2026-12-15')).toBe(5);
    expect(periodIndexOf(monthly, '2026-06-30')).toBeNull();
  });
});

describe('comparaison budget / réel', () => {
  const base = { thresholdPercent: 90, periodClosed: false };
  it('dépense : écart, taux, alerte au seuil et dépassement', () => {
    expect(
      compareCell({ ...base, kind: 'EXPENSE', budget: mad('10000'), actual: mad('8000') }),
    ).toEqual({
      budget: '10000.00',
      actual: '8000.00',
      variance: '-2000.00',
      ratio: '0.8000',
      status: 'ON_TRACK',
    });
    expect(
      compareCell({ ...base, kind: 'EXPENSE', budget: mad('10000'), actual: mad('9000') }).status,
    ).toBe('WARNING');
    expect(
      compareCell({ ...base, kind: 'EXPENSE', budget: mad('10000'), actual: mad('10000.01') }),
    ).toMatchObject({ status: 'OVER', variance: '0.01' });
    expect(
      compareCell({ ...base, kind: 'EXPENSE', budget: mad('0'), actual: mad('50') }),
    ).toMatchObject({ status: 'OVER', ratio: null });
    expect(
      compareCell({ ...base, kind: 'EXPENSE', budget: mad('0'), actual: mad('0') }).status,
    ).toBe('ON_TRACK');
  });

  it('revenu : alerte seulement si la période est close et l’objectif manqué', () => {
    expect(
      compareCell({ ...base, kind: 'INCOME', budget: mad('10000'), actual: mad('5000') }).status,
    ).toBe('ON_TRACK');
    expect(
      compareCell({
        ...base,
        periodClosed: true,
        kind: 'INCOME',
        budget: mad('10000'),
        actual: mad('5000'),
      }).status,
    ).toBe('WARNING');
    expect(
      compareCell({
        ...base,
        periodClosed: true,
        kind: 'INCOME',
        budget: mad('10000'),
        actual: mad('15000'),
      }).status,
    ).toBe('ON_TRACK');
  });

  it('refuse de budgéter une catégorie et sa sous-catégorie', () => {
    expect(
      checkLineCategories([
        { id: 'p', parentId: null },
        { id: 'c', parentId: 'p' },
      ]),
    ).toBe('BUDGET_PARENT_AND_CHILD');
    expect(
      checkLineCategories([
        { id: 'c', parentId: 'p' },
        { id: 'x', parentId: null },
      ]),
    ).toBeNull();
  });
});
