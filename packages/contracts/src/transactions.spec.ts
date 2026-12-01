import { describe, expect, it } from 'vitest';
import {
  createTransactionSchema,
  createTransferSchema,
  transactionQuerySchema,
  updateTransactionSchema,
  voidTransactionSchema,
} from './transactions.js';

const ACCOUNT = '01930000-0000-7000-8000-000000000001';
const OTHER = '01930000-0000-7000-8000-000000000002';

describe('createTransactionSchema', () => {
  const base = {
    type: 'EXPENSE',
    accountId: ACCOUNT,
    date: '2026-12-01',
    description: ' Loyer décembre ',
    amount: '8000',
  };

  it('normalise et applique les valeurs par défaut', () => {
    expect(createTransactionSchema.parse(base)).toEqual({
      ...base,
      description: 'Loyer décembre',
      validate: false,
      allowDuplicate: false,
    });
  });

  it.each(['0', '-10', '0.0000', '1.23456', 'abc'])('refuse le montant « %s »', (amount) => {
    expect(createTransactionSchema.safeParse({ ...base, amount }).success).toBe(false);
  });

  it('exige un sens et interdit la catégorie pour un ajustement', () => {
    expect(createTransactionSchema.safeParse({ ...base, type: 'ADJUSTMENT' }).success).toBe(false);
    expect(
      createTransactionSchema.safeParse({ ...base, type: 'ADJUSTMENT', direction: 'IN' }).success,
    ).toBe(true);
    expect(
      createTransactionSchema.safeParse({
        ...base,
        type: 'ADJUSTMENT',
        direction: 'IN',
        categoryId: OTHER,
      }).success,
    ).toBe(false);
  });

  it('refuse un transfert par cette route', () => {
    expect(createTransactionSchema.safeParse({ ...base, type: 'TRANSFER' }).success).toBe(false);
  });
});

describe('createTransferSchema', () => {
  it('exige deux comptes différents', () => {
    const transfer = {
      fromAccountId: ACCOUNT,
      toAccountId: ACCOUNT,
      date: '2026-12-01',
      description: 'Virement',
      amount: '100',
    };
    expect(createTransferSchema.safeParse(transfer).success).toBe(false);
    expect(createTransferSchema.safeParse({ ...transfer, toAccountId: OTHER }).success).toBe(true);
  });
});

describe('updateTransactionSchema et voidTransactionSchema', () => {
  it('exige la version et un motif d’annulation', () => {
    expect(updateTransactionSchema.safeParse({ description: 'X' }).success).toBe(false);
    expect(updateTransactionSchema.parse({ version: 2, description: 'X' })).toEqual({
      version: 2,
      description: 'X',
    });
    expect(voidTransactionSchema.safeParse({ reason: '' }).success).toBe(false);
  });
});

describe('transactionQuerySchema', () => {
  it('ignore les filtres vides et applique les valeurs par défaut', () => {
    expect(transactionQuerySchema.parse({ q: '', status: '', page: '2' })).toEqual({
      page: 2,
      pageSize: 25,
      sort: 'date:desc',
    });
  });

  it('valide les filtres', () => {
    expect(transactionQuerySchema.safeParse({ status: 'PAID' }).success).toBe(false);
    expect(transactionQuerySchema.safeParse({ dateFrom: '01/12/2026' }).success).toBe(false);
    expect(transactionQuerySchema.safeParse({ sort: 'description:asc' }).success).toBe(false);
    expect(transactionQuerySchema.parse({ amountMin: '100', type: 'TRANSFER' })).toMatchObject({
      amountMin: '100',
      type: 'TRANSFER',
    });
  });
});
