import { describe, expect, it } from 'vitest';
import { currency, isCurrencyCode, minorUnits } from './currency.js';
import { MoneyError } from './errors.js';

describe('currency', () => {
  it('normalise et valide les codes ISO 4217', () => {
    expect(currency(' mad ')).toBe('MAD');
    expect(isCurrencyCode('EUR')).toBe(true);
    expect(isCurrencyCode('eur')).toBe(false);
    expect(() => currency('EURO')).toThrow(MoneyError);
  });

  it('connaît les unités mineures', () => {
    expect(minorUnits(currency('MAD'))).toBe(2);
    expect(minorUnits(currency('TND'))).toBe(3);
    expect(minorUnits(currency('JPY'))).toBe(0);
  });
});
