import { describe, expect, it } from 'vitest';
import {
  createCategorySchema,
  createExchangeRateSchema,
  createFinancialAccountSchema,
  isPnlClassAllowed,
  updateCategorySchema,
  updateFinancialAccountSchema,
} from './finance.js';

describe('createFinancialAccountSchema', () => {
  const valid = {
    name: ' Banque principale ',
    type: 'BANK',
    currency: 'MAD',
    openingBalance: '15000.50',
    openingBalanceDate: '2026-01-01',
  };

  it('normalise et applique les valeurs par défaut', () => {
    expect(createFinancialAccountSchema.parse({ ...valid, institution: '' })).toEqual({
      ...valid,
      name: 'Banque principale',
      institution: null,
      isActive: true,
    });
  });

  it('accepte un solde négatif (découvert) mais refuse un nombre JSON ou trop de décimales', () => {
    expect(
      createFinancialAccountSchema.safeParse({ ...valid, openingBalance: '-200' }).success,
    ).toBe(true);
    expect(
      createFinancialAccountSchema.safeParse({ ...valid, openingBalance: 15000 }).success,
    ).toBe(false);
    expect(
      createFinancialAccountSchema.safeParse({ ...valid, openingBalance: '1.12345' }).success,
    ).toBe(false);
  });

  it('refuse un type, une devise ou une date invalides', () => {
    expect(createFinancialAccountSchema.safeParse({ ...valid, type: 'CRYPTO' }).success).toBe(
      false,
    );
    expect(createFinancialAccountSchema.safeParse({ ...valid, currency: 'XYZ' }).success).toBe(
      false,
    );
    expect(
      createFinancialAccountSchema.safeParse({ ...valid, openingBalanceDate: '01/01/2026' })
        .success,
    ).toBe(false);
  });

  it('autorise une mise à jour partielle', () => {
    expect(updateFinancialAccountSchema.parse({ isActive: false })).toEqual({ isActive: false });
  });
});

describe('catégories', () => {
  it('vérifie la compatibilité nature / classement', () => {
    expect(isPnlClassAllowed('INCOME', 'REVENUE')).toBe(true);
    expect(isPnlClassAllowed('INCOME', 'COST_OF_SALES')).toBe(false);
    expect(isPnlClassAllowed('EXPENSE', 'REVENUE')).toBe(false);
    expect(isPnlClassAllowed('EXPENSE', 'TAX')).toBe(true);
  });

  it('refuse un classement incompatible et normalise la couleur', () => {
    expect(
      createCategorySchema.safeParse({
        kind: 'INCOME',
        name: 'Ventes',
        pnlClass: 'OPERATING_EXPENSE',
      }).success,
    ).toBe(false);
    expect(
      createCategorySchema.parse({
        kind: 'EXPENSE',
        name: 'Loyer',
        pnlClass: 'OPERATING_EXPENSE',
        color: '#AABBCC',
      }),
    ).toMatchObject({ color: '#aabbcc' });
    expect(
      createCategorySchema.safeParse({ kind: 'EXPENSE', name: 'X', pnlClass: 'TAX', color: 'red' })
        .success,
    ).toBe(false);
  });

  it('ne permet pas de changer la nature après création', () => {
    expect(updateCategorySchema.parse({ kind: 'INCOME', name: 'Y' })).toEqual({ name: 'Y' });
  });
});

describe('createExchangeRateSchema', () => {
  it('accepte un taux positif avec au plus 8 décimales', () => {
    expect(
      createExchangeRateSchema.safeParse({
        currency: 'EUR',
        rate: '10.85470000',
        rateDate: '2026-12-01',
      }).success,
    ).toBe(true);
  });

  it.each(['0', '0.00000000', '-1', '1.123456789', '10,85', ''])(
    'refuse le taux « %s »',
    (rate) => {
      expect(
        createExchangeRateSchema.safeParse({ currency: 'EUR', rate, rateDate: '2026-12-01' })
          .success,
      ).toBe(false);
    },
  );
});
