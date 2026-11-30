import { describe, expect, it } from 'vitest';
import { MoneyError } from './errors.js';
import { parseAmount, type ParseAmountOptions } from './parse.js';

describe('parseAmount', () => {
  it.each([
    ['1234.56', '1234.56'],
    ['1234,56', '1234.56'],
    ['1 234,56', '1234.56'],
    ['1 234,56', '1234.56'],
    ['1 234 567,8', '1234567.8'],
    ['1.234,56', '1234.56'],
    ['1,234.56', '1234.56'],
    ['1.234.567', '1234567'],
    ['1,234,567.89', '1234567.89'],
    ["1'234.50", '1234.5'],
    ['-12,5', '-12.5'],
    ['+3', '3'],
    ['(1 234,56)', '-1234.56'],
    ['250,00-', '-250'],
    ['0', '0'],
    ['-0,00', '0'],
    ['007', '7'],
  ])('interprète « %s » comme %s', (input, expected) => {
    expect(parseAmount(input).toFixed()).toBe(expected);
  });

  it('utilise le séparateur décimal indiqué pour lever l’ambiguïté', () => {
    expect(parseAmount('1,234').toFixed()).toBe('1.234');
    expect(parseAmount('1,234', { decimalSeparator: '.' }).toFixed()).toBe('1234');
    expect(parseAmount('1.234', { decimalSeparator: ',' }).toFixed()).toBe('1234');
    expect(parseAmount('1.234,5', { decimalSeparator: ',' }).toFixed()).toBe('1234.5');
  });

  it.each([
    [''],
    ['   '],
    ['abc'],
    ['12a'],
    ['1,2,3'],
    ['1.2.3,4.5'],
    ['--5'],
    ['(-5)'],
    ['1e5'],
    ['12,34,56'],
    ['1,23.45'],
    ['1.234,56', { decimalSeparator: '.' as const }],
    ['5,5,5', { decimalSeparator: ',' as const }],
    ['.'],
  ])('rejette « %s »', (input, options?: ParseAmountOptions) => {
    expect(() => parseAmount(input, options)).toThrow(MoneyError);
  });
});
