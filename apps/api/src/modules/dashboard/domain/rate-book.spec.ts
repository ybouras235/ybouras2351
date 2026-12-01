import { describe, expect, it } from 'vitest';
import { RateBook } from './rate-book';

describe('RateBook', () => {
  const book = new RateBook('MAD', [
    { currency: 'EUR', rateDate: '2026-03-01', rate: '10.80' },
    { currency: 'EUR', rateDate: '2026-01-01', rate: '10.50' },
    { currency: 'EUR', rateDate: '2026-06-01', rate: '11.00' },
  ]);

  it('utilise le dernier taux connu à la date du montant', () => {
    expect(book.rateAt('EUR', '2026-02-15')).toBe('10.50');
    expect(book.rateAt('EUR', '2026-03-01')).toBe('10.80');
    expect(book.rateAt('EUR', '2027-01-01')).toBe('11.00');
    expect(book.convert('100', 'EUR', '2026-04-01')?.toString()).toBe('1080.00');
    expect(book.convert('12.5', 'MAD', '2020-01-01')?.toString()).toBe('12.50');
  });

  it('exclut et signale un montant sans taux à sa date', () => {
    expect(book.convert('100', 'EUR', '2025-12-31')).toBeNull();
    expect(book.convert('100', 'USD', '2026-04-01')).toBeNull();
    expect(book.convert('0', 'GBP', '2026-04-01')).toBeNull();
    expect(book.unconvertedCurrencies).toEqual(['EUR', 'USD']);
  });
});
