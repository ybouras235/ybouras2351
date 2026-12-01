import { describe, expect, it } from 'vitest';
import { importMappingSchema } from './imports.js';

const base = {
  accountId: '0190a6b0-0000-7000-8000-000000000001',
  dateFormat: 'DD/MM/YYYY',
  decimalSeparator: ',',
} as const;

describe('importMappingSchema', () => {
  it('exige la colonne montant en mode signé', () => {
    expect(
      importMappingSchema.safeParse({
        ...base,
        amountMode: 'signed',
        columns: { date: 0, description: 1 },
      }).success,
    ).toBe(false);
    expect(
      importMappingSchema.safeParse({
        ...base,
        amountMode: 'signed',
        columns: { date: 0, description: 1, amount: 2 },
      }).success,
    ).toBe(true);
  });

  it('exige au moins une colonne débit ou crédit en mode débit/crédit', () => {
    expect(
      importMappingSchema.safeParse({
        ...base,
        amountMode: 'debitCredit',
        columns: { date: 0, description: 1, amount: 2 },
      }).success,
    ).toBe(false);
    expect(
      importMappingSchema.safeParse({
        ...base,
        amountMode: 'debitCredit',
        columns: { date: 0, description: 1, debit: 2, credit: null },
      }).success,
    ).toBe(true);
  });

  it('refuse un format de date inconnu', () => {
    expect(
      importMappingSchema.safeParse({
        ...base,
        dateFormat: 'YYYY/DD/MM',
        amountMode: 'signed',
        columns: { date: 0, description: 1, amount: 2 },
      }).success,
    ).toBe(false);
  });
});
