import { describe, expect, it } from 'vitest';
import { formatMoney } from './format.js';
import { Money } from './money.js';

// Normalise les espaces insécables pour des assertions lisibles.
const plain = (value: string): string => value.replace(/[\u00A0\u202F]/g, ' ');

describe('formatMoney', () => {
  it('formate en français avec le code devise', () => {
    expect(plain(formatMoney(Money.of('1234567.891', 'MAD'), 'fr'))).toBe('1 234 567,89 MAD');
    // Données CLDR : la locale fr-MA utilise le point comme séparateur de milliers.
    expect(plain(formatMoney(Money.of('1234567.891', 'MAD'), 'fr-MA'))).toBe('1.234.567,89 MAD');
  });

  it('formate en anglais', () => {
    expect(plain(formatMoney(Money.of('-1234.5', 'MAD'), 'en'))).toBe('-MAD 1,234.50');
  });

  it('formate en arabe (Maroc)', () => {
    const formatted = formatMoney(Money.of('1234.5', 'MAD'), 'ar-MA');
    expect(formatted).toMatch(/MAD/);
    expect(formatted).toMatch(/1\.234,50/);
  });

  it('respecte les unités mineures et les options', () => {
    expect(plain(formatMoney(Money.of('1000', 'JPY'), 'en', { currencyDisplay: 'symbol' }))).toBe(
      '¥1,000',
    );
    expect(plain(formatMoney(Money.of('5', 'MAD'), 'en', { signDisplay: 'always' }))).toBe(
      '+MAD 5.00',
    );
  });

  it('ne perd pas de précision sur les grands montants', () => {
    expect(plain(formatMoney(Money.of('999999999999999.99', 'MAD'), 'en'))).toBe(
      'MAD 999,999,999,999,999.99',
    );
  });
});
