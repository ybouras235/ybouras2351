import { describe, expect, it } from 'vitest';
import { budgetLinesSchema, createBudgetSchema } from './budgets.js';

describe('budgets', () => {
  it('un budget commence le 1er d’un mois, avec un seuil d’alerte entre 50 et 100 %', () => {
    expect(
      createBudgetSchema.parse({
        name: 'Budget 2027',
        periodicity: 'MONTHLY',
        startDate: '2027-01-01',
      }),
    ).toMatchObject({ alertThresholdPercent: 90 });
    expect(
      createBudgetSchema.safeParse({ name: 'x', periodicity: 'MONTHLY', startDate: '2027-01-15' })
        .success,
    ).toBe(false);
    expect(
      createBudgetSchema.safeParse({ name: 'x', periodicity: 'WEEKLY', startDate: '2027-01-01' })
        .success,
    ).toBe(false);
    expect(
      createBudgetSchema.safeParse({
        name: 'x',
        periodicity: 'YEARLY',
        startDate: '2027-01-01',
        alertThresholdPercent: 120,
      }).success,
    ).toBe(false);
  });

  it('lignes : montants positifs, une catégorie au plus une fois', () => {
    const id = '0190a6b0-0000-7000-8000-000000000001';
    expect(
      budgetLinesSchema.safeParse({
        version: 1,
        lines: [{ categoryId: id, amounts: ['1000', '-5'] }],
      }).success,
    ).toBe(false);
    expect(
      budgetLinesSchema.safeParse({
        version: 1,
        lines: [
          { categoryId: id, amounts: ['1'] },
          { categoryId: id, amounts: ['2'] },
        ],
      }).success,
    ).toBe(false);
    expect(
      budgetLinesSchema.safeParse({ version: 1, lines: [{ categoryId: id, amounts: ['1000.50'] }] })
        .success,
    ).toBe(true);
  });
});
