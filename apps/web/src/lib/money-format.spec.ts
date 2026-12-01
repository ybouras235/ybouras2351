import { describe, expect, it } from 'vitest';
import {
  formatAmount,
  formatRate,
  numberLocale,
  parseUserAmount,
  parseUserRate,
} from './money-format';

const plain = (value: string) => value.replace(/[\u00A0\u202F]/g, ' ');

describe('formatAmount', () => {
  it('formate selon la langue de l’interface', () => {
    expect(plain(formatAmount('1234567.5', 'MAD', 'fr'))).toBe('1 234 567,50 MAD');
    expect(plain(formatAmount('-1234.5', 'EUR', 'en'))).toBe('-EUR 1,234.50');
    expect(formatAmount('1234.5', 'MAD', 'ar')).toMatch(/1\.234,50/);
    expect(numberLocale('xx')).toBe('fr');
  });
});

describe('parseUserAmount', () => {
  it.each([
    ['1 234,56', '1234.56'],
    ['1,234.56', '1234.56'],
    ['-12,5', '-12.5'],
    ['(300)', '-300'],
    ['0', '0'],
  ])('« %s » → %s', (input, expected) => {
    expect(parseUserAmount(input)).toBe(expected);
  });

  it.each(['', 'abc', '1,23456', '1.2.3,4'])('refuse « %s »', (input) => {
    expect(parseUserAmount(input)).toBeNull();
  });
});

describe('parseUserRate', () => {
  it('accepte jusqu’à 8 décimales strictement positives', () => {
    expect(parseUserRate('10,8547')).toBe('10.8547');
    expect(parseUserRate('0.00000001')).toBe('0.00000001');
    expect(parseUserRate('0')).toBeNull();
    expect(parseUserRate('-1')).toBeNull();
    expect(parseUserRate('1.123456789')).toBeNull();
    expect(parseUserRate('x')).toBeNull();
  });
});

describe('formatRate', () => {
  it('retire les zéros superflus et suit le séparateur décimal de la langue', () => {
    expect(formatRate('10.85470000', 'fr')).toBe('10,8547');
    expect(formatRate('10.85470000', 'en')).toBe('10.8547');
    expect(formatRate('11.00000000', 'fr')).toBe('11');
  });
});
