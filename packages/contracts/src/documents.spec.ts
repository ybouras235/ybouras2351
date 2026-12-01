import { describe, expect, it } from 'vitest';
import {
  createCounterpartySchema,
  createDocumentSchema,
  createPaymentSchema,
  documentQuerySchema,
  taxRateSchema,
  updateDocumentSchema,
} from './documents.js';

describe('createCounterpartySchema', () => {
  it('normalise les champs facultatifs vides en null', () => {
    expect(
      createCounterpartySchema.parse({
        kind: 'CUSTOMER',
        name: ' Marjane ',
        email: '',
        taxId: '',
        paymentTermsDays: 30,
      }),
    ).toEqual({
      kind: 'CUSTOMER',
      name: 'Marjane',
      email: null,
      taxId: null,
      paymentTermsDays: 30,
    });
  });

  it('valide l’email et le délai de paiement', () => {
    expect(
      createCounterpartySchema.safeParse({ kind: 'SUPPLIER', name: 'X', email: 'pas-un-email' })
        .success,
    ).toBe(false);
    expect(
      createCounterpartySchema.safeParse({ kind: 'SUPPLIER', name: 'X', paymentTermsDays: 400 })
        .success,
    ).toBe(false);
    expect(
      createCounterpartySchema.parse({
        kind: 'SUPPLIER',
        name: 'X',
        email: 'Compta@Fournisseur.MA',
      }).email,
    ).toBe('compta@fournisseur.ma');
  });
});

describe('createDocumentSchema', () => {
  const base = {
    kind: 'INVOICE',
    issueDate: '2026-11-01',
    dueDate: '2026-12-01',
    currency: 'MAD',
    subtotal: '10000',
    taxRate: '20',
  };

  it('accepte un document valide', () => {
    expect(createDocumentSchema.safeParse(base).success).toBe(true);
  });

  it('refuse une échéance antérieure à l’émission, un HT négatif, un taux invalide', () => {
    expect(createDocumentSchema.safeParse({ ...base, dueDate: '2026-10-31' }).success).toBe(false);
    expect(createDocumentSchema.safeParse({ ...base, subtotal: '-1' }).success).toBe(false);
    expect(createDocumentSchema.safeParse({ ...base, taxRate: '120' }).success).toBe(false);
  });

  it('exige la version pour une modification', () => {
    expect(updateDocumentSchema.safeParse({ description: 'X' }).success).toBe(false);
    expect(updateDocumentSchema.parse({ version: 1, description: 'X' })).toEqual({
      version: 1,
      description: 'X',
    });
  });
});

describe('taxRateSchema', () => {
  it.each(['0', '7', '10', '14', '20', '5.5', '100', '100.00'])('accepte %s', (rate) => {
    expect(taxRateSchema.safeParse(rate).success).toBe(true);
  });
  it.each(['-1', '100.01', '101', '5.555', '20%', ''])('refuse « %s »', (rate) => {
    expect(taxRateSchema.safeParse(rate).success).toBe(false);
  });
});

describe('paiements et requêtes', () => {
  it('exige un montant de paiement strictement positif', () => {
    const payment = {
      accountId: '01930000-0000-7000-8000-000000000001',
      date: '2026-11-10',
      amount: '0',
    };
    expect(createPaymentSchema.safeParse(payment).success).toBe(false);
    expect(createPaymentSchema.parse({ ...payment, amount: '500' })).toMatchObject({
      validate: false,
    });
  });

  it('applique les valeurs par défaut de la liste', () => {
    expect(documentQuerySchema.parse({ kind: 'BILL', status: '' })).toEqual({
      kind: 'BILL',
      page: 1,
      pageSize: 25,
      sort: 'issueDate:desc',
    });
  });
});
