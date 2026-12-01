import { describe, expect, it } from 'vitest';
import { computeTreasury } from './treasury';

const asOf = '2026-12-01';

describe('computeTreasury', () => {
  it('additionne les comptes de la devise de base avec une précision exacte', () => {
    const result = computeTreasury({
      baseCurrency: 'MAD',
      asOf,
      accounts: [
        { currency: 'MAD', balance: '0.1000' },
        { currency: 'MAD', balance: '0.2000' },
        { currency: 'MAD', balance: '-1500.0000' },
      ],
      rates: new Map(),
    });
    expect(result.total).toBe('-1499.70');
    expect(result.unconvertedCurrencies).toEqual([]);
    expect(result.byCurrency).toEqual([
      {
        currency: 'MAD',
        amount: '-1499.70',
        accountCount: 3,
        converted: '-1499.70',
        rate: null,
        rateDate: null,
      },
    ]);
  });

  it('convertit les autres devises avec le taux fourni', () => {
    const result = computeTreasury({
      baseCurrency: 'MAD',
      asOf,
      accounts: [
        { currency: 'EUR', balance: '1000.0000' },
        { currency: 'MAD', balance: '5000.0000' },
      ],
      rates: new Map([['EUR', { rate: '10.85470000', rateDate: '2026-11-28' }]]),
    });
    expect(result.total).toBe('15854.70');
    expect(result.byCurrency[0]).toMatchObject({ currency: 'MAD' });
    expect(result.byCurrency[1]).toEqual({
      currency: 'EUR',
      amount: '1000.00',
      accountCount: 1,
      converted: '10854.70',
      rate: '10.85470000',
      rateDate: '2026-11-28',
    });
  });

  it('n’additionne jamais une devise sans taux : elle est exclue et signalée', () => {
    const result = computeTreasury({
      baseCurrency: 'MAD',
      asOf,
      accounts: [
        { currency: 'MAD', balance: '100.0000' },
        { currency: 'USD', balance: '50.0000' },
        { currency: 'EUR', balance: '10.0000' },
      ],
      rates: new Map([['EUR', { rate: '11', rateDate: asOf }]]),
    });
    expect(result.total).toBe('210.00');
    expect(result.unconvertedCurrencies).toEqual(['USD']);
    expect(result.byCurrency.find((r) => r.currency === 'USD')).toMatchObject({
      converted: null,
      rate: null,
    });
  });

  it('renvoie un total nul (et non zéro) en l’absence de compte', () => {
    expect(computeTreasury({ baseCurrency: 'MAD', asOf, accounts: [], rates: new Map() })).toEqual({
      baseCurrency: 'MAD',
      asOf,
      total: null,
      byCurrency: [],
      unconvertedCurrencies: [],
    });
  });
});
