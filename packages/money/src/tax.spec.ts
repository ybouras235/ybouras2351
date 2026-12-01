import { describe, expect, it } from 'vitest';
import { Decimal } from './decimal.js';
import { MoneyError } from './errors.js';
import { computeDocumentTotals } from './tax.js';

describe('computeDocumentTotals', () => {
  it.each([
    ['10000', '20', '2000.00', '12000.00'],
    ['1234.56', '20', '246.91', '1481.47'],
    ['99.99', '7', '7.00', '106.99'],
    ['100', '14', '14.00', '114.00'],
    ['100', '0', '0.00', '100.00'],
    ['0.05', '10', '0.01', '0.06'],
  ])('%s HT à %s %% → TVA %s, TTC %s', (ht, rate, tax, ttc) => {
    const totals = computeDocumentTotals(ht, rate, 'MAD');
    expect(totals.taxAmount.toString()).toBe(tax);
    expect(totals.total.toString()).toBe(ttc);
    expect(totals.subtotal.plus(totals.taxAmount).equals(totals.total)).toBe(true);
  });

  it('arrondit aux unités mineures de la devise et accepte un taux décimal', () => {
    expect(computeDocumentTotals('1000', '7.5', 'TND').taxAmount.toString()).toBe('75.000');
    expect(computeDocumentTotals('1001', new Decimal('5.5'), 'JPY').taxAmount.toString()).toBe(
      '55',
    );
  });

  it.each([
    ['-10', '20'],
    ['10', '-1'],
    ['10', '101'],
    ['10', '5.555'],
  ])('refuse HT %s ou taux %s', (ht, rate) => {
    expect(() => computeDocumentTotals(ht, rate, 'MAD')).toThrow(MoneyError);
  });
});
