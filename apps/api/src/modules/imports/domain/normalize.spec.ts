import { describe, expect, it } from 'vitest';
import {
  detectDateFormat,
  detectDecimalSeparator,
  lookupKey,
  normalizeRow,
  type NormalizeContext,
  parseDate,
  suggestMapping,
} from './normalize';

const ctx = (overrides: Partial<NormalizeContext['mapping']> = {}): NormalizeContext => ({
  mapping: {
    accountId: 'acc',
    columns: { date: 0, description: 1, amount: 2, reference: 3, category: 4, counterparty: 5 },
    dateFormat: 'DD/MM/YYYY',
    decimalSeparator: ',',
    amountMode: 'signed',
    ...overrides,
  },
  openingBalanceDate: '2026-01-01',
  categories: {
    INCOME: new Map([
      [lookupKey('Ventes de marchandises'), { id: 'c-sales', name: 'Ventes de marchandises' }],
    ]),
    EXPENSE: new Map([[lookupKey('Loyer'), { id: 'c-rent', name: 'Loyer' }]]),
  },
  counterparties: {
    CUSTOMER: new Map([[lookupKey('Client Atlas'), { id: 'p-1', name: 'Client Atlas' }]]),
    SUPPLIER: new Map(),
  },
});

describe('suggestMapping', () => {
  it('reconnaît les en-têtes usuels (accents, casse, débit/crédit)', () => {
    const suggestion = suggestMapping(
      ['Date opération', 'Libellé', 'Débit', 'Crédit', 'Réf.'],
      [['05/03/2026', 'Loyer', '8 000,00', null, 'V-1']],
    );
    expect(suggestion).toEqual({
      columns: {
        date: 0,
        description: 1,
        amount: null,
        debit: 2,
        credit: 3,
        reference: 4,
        category: null,
        counterparty: null,
      },
      amountMode: 'debitCredit',
      dateFormat: 'DD/MM/YYYY',
      decimalSeparator: ',',
    });
  });

  it('détecte le format de date et le séparateur décimal', () => {
    expect(detectDateFormat(['2026-03-05'])).toBe('YYYY-MM-DD');
    expect(detectDateFormat(['03/25/2026'])).toBe('MM/DD/YYYY');
    expect(detectDateFormat(['05.03.2026'])).toBe('DD.MM.YYYY');
    expect(detectDateFormat(['05/03/2026'])).toBe('DD/MM/YYYY');
    expect(detectDecimalSeparator(['1,234.50'])).toBe('.');
    expect(detectDecimalSeparator(['1.234,50'])).toBe(',');
  });
});

describe('parseDate', () => {
  it('lit le format choisi, l’ISO, les années à 2 chiffres et les numéros de série Excel', () => {
    expect(parseDate('5/3/2026', 'DD/MM/YYYY')).toBe('2026-03-05');
    expect(parseDate('03/05/26', 'MM/DD/YYYY')).toBe('2026-03-05');
    expect(parseDate('2026-03-05', 'DD/MM/YYYY')).toBe('2026-03-05');
    expect(parseDate('05/03/2026 14:30', 'DD/MM/YYYY')).toBe('2026-03-05');
    expect(parseDate(46086, 'DD/MM/YYYY')).toBe('2026-03-05');
  });

  it('refuse une date impossible ou au mauvais format', () => {
    expect(parseDate('31/02/2026', 'DD/MM/YYYY')).toBeNull();
    expect(parseDate('2026/03/05', 'DD/MM/YYYY')).toBeNull();
    expect(parseDate(3.5, 'DD/MM/YYYY')).toBeNull();
  });
});

describe('normalizeRow', () => {
  it('convertit une ligne valide : sens selon le signe, catégorie et tiers reconnus', () => {
    expect(
      normalizeRow(
        [
          '06/03/2026',
          '  Vente   comptoir ',
          '1 250,50',
          'F-9',
          'ventes de marchandises',
          'CLIENT ATLAS',
        ],
        ctx(),
      ),
    ).toEqual({
      row: {
        date: '2026-03-06',
        description: 'Vente comptoir',
        amount: '1250.5000',
        direction: 'IN',
        reference: 'F-9',
        category: { id: 'c-sales', name: 'Ventes de marchandises' },
        counterparty: { id: 'p-1', name: 'Client Atlas' },
      },
      errors: [],
      warnings: [],
    });
  });

  it('accepte les négatifs comptables et les nombres XLSX', () => {
    expect(normalizeRow(['05/03/2026', 'Loyer', '(8 000,00)'], ctx()).row).toMatchObject({
      amount: '8000.0000',
      direction: 'OUT',
    });
    expect(normalizeRow([46086, 'Loyer', -8000.000000001], ctx()).row).toMatchObject({
      date: '2026-03-05',
      amount: '8000.0000',
      direction: 'OUT',
    });
  });

  it('signale une catégorie de mauvaise nature ou un tiers inconnu, sans bloquer', () => {
    const result = normalizeRow(
      ['05/03/2026', 'Loyer', '-100', null, 'Ventes de marchandises', 'Inconnu'],
      ctx(),
    );
    expect(result.row?.category).toBeNull();
    expect(result.warnings).toEqual(['CATEGORY_NOT_FOUND', 'COUNTERPARTY_NOT_FOUND']);
  });

  it('liste toutes les erreurs bloquantes', () => {
    expect(normalizeRow([null, null, null], ctx()).errors).toEqual([
      'DATE_MISSING',
      'DESCRIPTION_MISSING',
      'AMOUNT_MISSING',
    ]);
    expect(normalizeRow(['31/02/2026', 'x', 'abc'], ctx()).errors).toEqual([
      'DATE_INVALID',
      'AMOUNT_INVALID',
    ]);
    expect(normalizeRow(['05/12/2025', 'x', '0'], ctx()).errors).toEqual([
      'DATE_BEFORE_OPENING_BALANCE',
      'AMOUNT_ZERO',
    ]);
    expect(normalizeRow(['05/03/2026', 'x', '1,23456'], ctx()).errors).toEqual(['AMOUNT_INVALID']);
  });

  it('mode débit / crédit', () => {
    const debitCredit = ctx({
      amountMode: 'debitCredit',
      columns: { date: 0, description: 1, debit: 2, credit: 3 },
    });
    expect(normalizeRow(['05/03/2026', 'Loyer', '8 000,00', null], debitCredit).row).toMatchObject({
      direction: 'OUT',
      amount: '8000.0000',
    });
    expect(normalizeRow(['05/03/2026', 'Vente', '', '500'], debitCredit).row).toMatchObject({
      direction: 'IN',
    });
    expect(normalizeRow(['05/03/2026', 'x', '1', '2'], debitCredit).errors).toEqual([
      'AMOUNT_BOTH_SIDES',
    ]);
    expect(normalizeRow(['05/03/2026', 'x', null, null], debitCredit).errors).toEqual([
      'AMOUNT_MISSING',
    ]);
  });
});
