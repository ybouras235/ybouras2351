import { Money } from '@financepilot/money';
import { describe, expect, it } from 'vitest';
import {
  checkCounterparty,
  checkPayment,
  documentStatus,
  expectedCounterpartyKind,
} from './document-rules';

const mad = (amount: string) => Money.of(amount, 'MAD');
const status = (
  lifecycle: 'DRAFT' | 'ISSUED' | 'CANCELLED',
  paid: string,
  dueDate = '2026-12-31',
  today = '2026-12-01',
) => documentStatus({ lifecycle, total: mad('12000'), paid: mad(paid), dueDate, today });

describe('documentStatus', () => {
  it('distingue brouillon, émis, partiellement payé, payé et annulé', () => {
    expect(status('DRAFT', '0').status).toBe('DRAFT');
    expect(status('ISSUED', '0')).toMatchObject({ status: 'ISSUED', overdueDays: 0 });
    expect(status('ISSUED', '5000').status).toBe('PARTIALLY_PAID');
    expect(status('ISSUED', '5000').remaining.toString()).toBe('7000.00');
    expect(status('ISSUED', '12000').status).toBe('PAID');
    expect(status('CANCELLED', '0')).toMatchObject({ status: 'CANCELLED' });
    expect(status('CANCELLED', '0').remaining.toString()).toBe('0.00');
  });

  it('calcule le retard à partir de l’échéance et de la date du jour', () => {
    expect(status('ISSUED', '0', '2026-11-01')).toMatchObject({
      status: 'OVERDUE',
      overdueDays: 30,
    });
    expect(status('ISSUED', '5000', '2026-11-30')).toMatchObject({
      status: 'OVERDUE',
      overdueDays: 1,
    });
    // Le jour de l'échéance n'est pas encore un retard ; un document soldé n'est jamais en retard.
    expect(status('ISSUED', '0', '2026-12-01').status).toBe('ISSUED');
    expect(status('ISSUED', '12000', '2026-01-01').status).toBe('PAID');
  });
});

describe('checkPayment', () => {
  const base = {
    lifecycle: 'ISSUED' as const,
    documentCurrency: 'MAD',
    accountCurrency: 'MAD',
    issueDate: '2026-11-01',
    date: '2026-11-15',
    total: mad('12000'),
    committed: mad('0'),
    amount: mad('5000'),
  };

  it('accepte un paiement partiel puis le solde exact', () => {
    expect(checkPayment(base)).toBeNull();
    expect(checkPayment({ ...base, committed: mad('5000'), amount: mad('7000') })).toBeNull();
  });

  it('refuse de dépasser le reste dû, brouillons compris', () => {
    expect(checkPayment({ ...base, committed: mad('5000'), amount: mad('7000.01') })).toBe(
      'PAYMENT_EXCEEDS_BALANCE',
    );
  });

  it('refuse un document non émis, une autre devise, une date antérieure à l’émission', () => {
    expect(checkPayment({ ...base, lifecycle: 'DRAFT' })).toBe('DOCUMENT_NOT_ISSUED');
    expect(checkPayment({ ...base, lifecycle: 'CANCELLED' })).toBe('DOCUMENT_NOT_ISSUED');
    expect(checkPayment({ ...base, accountCurrency: 'EUR' })).toBe('PAYMENT_CURRENCY_MISMATCH');
    expect(checkPayment({ ...base, date: '2026-10-31' })).toBe('PAYMENT_BEFORE_ISSUE_DATE');
  });
});

describe('tiers', () => {
  it('attend un client pour un revenu et un fournisseur pour une dépense', () => {
    expect(expectedCounterpartyKind('INVOICE')).toBe('CUSTOMER');
    expect(expectedCounterpartyKind('INCOME')).toBe('CUSTOMER');
    expect(expectedCounterpartyKind('BILL')).toBe('SUPPLIER');
    expect(expectedCounterpartyKind('EXPENSE')).toBe('SUPPLIER');
  });

  it('refuse un tiers de mauvaise nature ou archivé', () => {
    expect(
      checkCounterparty({
        expected: 'CUSTOMER',
        counterparty: { kind: 'SUPPLIER', archived: false },
      }),
    ).toBe('COUNTERPARTY_KIND_MISMATCH');
    expect(
      checkCounterparty({
        expected: 'CUSTOMER',
        counterparty: { kind: 'CUSTOMER', archived: true },
      }),
    ).toBe('COUNTERPARTY_ARCHIVED');
    expect(
      checkCounterparty({
        expected: 'SUPPLIER',
        counterparty: { kind: 'SUPPLIER', archived: false },
      }),
    ).toBeNull();
  });
});
