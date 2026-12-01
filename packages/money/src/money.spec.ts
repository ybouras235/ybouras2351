import { describe, expect, it } from 'vitest';
import { Decimal, RoundingMode } from './decimal.js';
import { MoneyError } from './errors.js';
import { MAX_ABSOLUTE_AMOUNT, Money, sum } from './money.js';

function expectMoneyError(fn: () => unknown, code: MoneyError['code']): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(MoneyError);
    expect((error as MoneyError).code).toBe(code);
    return;
  }
  throw new Error(`Une MoneyError ${code} était attendue`);
}

describe('Money — construction', () => {
  it('construit un montant depuis une chaîne ou un Decimal', () => {
    expect(Money.of('1234.5', 'MAD').toStorageString()).toBe('1234.5000');
    expect(Money.of(new Decimal('10'), 'mad').currency).toBe('MAD');
    expect(Money.of(' -3.25 ', 'EUR').toString()).toBe('-3.25');
  });

  it('refuse les number (garde-fou à l’exécution pour le JS non typé)', () => {
    expectMoneyError(() => Money.of(12.5 as unknown as string, 'MAD'), 'INVALID_AMOUNT');
  });

  it('refuse les chaînes non numériques et les Decimal non finis', () => {
    expectMoneyError(() => Money.of('12,5', 'MAD'), 'INVALID_AMOUNT');
    expectMoneyError(() => Money.of('1e5', 'MAD'), 'INVALID_AMOUNT');
    expectMoneyError(() => Money.of('', 'MAD'), 'INVALID_AMOUNT');
    expectMoneyError(() => Money.of(new Decimal(Infinity), 'MAD'), 'INVALID_AMOUNT');
    expectMoneyError(() => Money.of(new Decimal(NaN), 'MAD'), 'INVALID_AMOUNT');
  });

  it('refuse plus de 4 décimales (échelle NUMERIC(19,4))', () => {
    expectMoneyError(() => Money.of('1.00001', 'MAD'), 'INVALID_AMOUNT');
    expect(Money.of('1.0001', 'MAD').toStorageString()).toBe('1.0001');
  });

  it('refuse un montant hors de la plage NUMERIC(19,4)', () => {
    expect(Money.of(MAX_ABSOLUTE_AMOUNT, 'MAD').toStorageString()).toBe('999999999999999.9999');
    expectMoneyError(() => Money.of('1000000000000000', 'MAD'), 'AMOUNT_OUT_OF_RANGE');
    expectMoneyError(
      () => Money.of(MAX_ABSOLUTE_AMOUNT, 'MAD').plus(Money.of('0.0001', 'MAD')),
      'AMOUNT_OUT_OF_RANGE',
    );
  });

  it('refuse un code devise invalide', () => {
    expectMoneyError(() => Money.of('1', 'DIRHAM'), 'INVALID_CURRENCY');
    expectMoneyError(() => Money.zero('M4D'), 'INVALID_CURRENCY');
  });

  it('normalise -0 en 0', () => {
    const value = Money.of('-0.00', 'MAD');
    expect(value.isZero()).toBe(true);
    expect(value.isNegative()).toBe(false);
    expect(value.toString()).toBe('0.00');
  });

  it('sérialise et désérialise sans perte', () => {
    const original = Money.of('98765.4321', 'MAD');
    expect(original.toJSON()).toEqual({ amount: '98765.43', currency: 'MAD' });
    const roundTrip = Money.fromJSON({ amount: original.toStorageString(), currency: 'MAD' });
    expect(roundTrip.equals(original)).toBe(true);
    expect(JSON.stringify({ total: Money.of('5', 'MAD') })).toBe(
      '{"total":{"amount":"5.00","currency":"MAD"}}',
    );
  });
});

describe('Money — arithmétique exacte', () => {
  it('0,1 + 0,2 vaut exactement 0,3', () => {
    const result = Money.of('0.1', 'MAD').plus(Money.of('0.2', 'MAD'));
    expect(result.equals(Money.of('0.3', 'MAD'))).toBe(true);
  });

  it('10 000 additions de 0,01 donnent exactement 100,00 (aucune dérive)', () => {
    let total = Money.zero('MAD');
    const cent = Money.of('0.01', 'MAD');
    for (let i = 0; i < 10_000; i++) total = total.plus(cent);
    expect(total.toStorageString()).toBe('100.0000');
  });

  it('soustrait, inverse et prend la valeur absolue', () => {
    const a = Money.of('100', 'MAD');
    const b = Money.of('250.75', 'MAD');
    expect(a.minus(b).toString()).toBe('-150.75');
    expect(a.negate().toString()).toBe('-100.00');
    expect(a.minus(b).abs().toString()).toBe('150.75');
  });

  it('multiplie avec arrondi HALF_UP par défaut à 4 décimales', () => {
    // TVA 20 % sur 99,99 → 19,998
    expect(Money.of('99.99', 'MAD').times('0.2').toStorageString()).toBe('19.9980');
    expect(Money.of('0.0001', 'MAD').times('0.5').toStorageString()).toBe('0.0001');
    expect(Money.of('0.0001', 'MAD').times('0.5', RoundingMode.HALF_EVEN).toStorageString()).toBe(
      '0.0000',
    );
    expect(Money.of('10', 'MAD').times(new Decimal('1.5')).toString()).toBe('15.00');
  });

  it('arrondit à l’échelle de la devise ou à une échelle donnée', () => {
    expect(Money.of('2.345', 'MAD').round().toStorageString()).toBe('2.3500');
    expect(Money.of('2.345', 'MAD').round(2, RoundingMode.HALF_EVEN).toStorageString()).toBe(
      '2.3400',
    );
    expect(Money.of('2.3456', 'TND').round().toStorageString()).toBe('2.3460');
    expect(Money.of('1234.5', 'JPY').round().toStorageString()).toBe('1235.0000');
  });
});

describe('Money — devises', () => {
  const mad = Money.of('100', 'MAD');
  const eur = Money.of('100', 'EUR');

  it.each([
    ['plus', () => mad.plus(eur)],
    ['minus', () => mad.minus(eur)],
    ['compare', () => mad.compare(eur)],
    ['greaterThan', () => mad.greaterThan(eur)],
    ['lessThan', () => mad.lessThan(eur)],
  ])('%s refuse de mélanger MAD et EUR (CURRENCY_MISMATCH)', (_name, operation) => {
    expectMoneyError(operation, 'CURRENCY_MISMATCH');
  });

  it('equals renvoie false entre devises différentes sans lever d’erreur', () => {
    expect(mad.equals(eur)).toBe(false);
  });

  it('sum refuse une liste multi-devises', () => {
    expectMoneyError(() => sum([mad, eur], 'MAD'), 'CURRENCY_MISMATCH');
  });
});

describe('Money — comparaisons', () => {
  it('compare des montants de même devise', () => {
    const small = Money.of('10', 'MAD');
    const big = Money.of('10.01', 'MAD');
    expect(small.compare(big)).toBe(-1);
    expect(big.compare(small)).toBe(1);
    expect(small.compare(Money.of('10.0000', 'MAD'))).toBe(0);
    expect(big.greaterThan(small)).toBe(true);
    expect(small.lessThan(big)).toBe(true);
    expect(small.isPositive()).toBe(true);
    expect(small.negate().isNegative()).toBe(true);
    expect(Money.zero('MAD').isPositive()).toBe(false);
  });
});

describe('sum', () => {
  it('additionne une liste et renvoie zéro pour une liste vide', () => {
    expect(sum([], 'MAD').toString()).toBe('0.00');
    const items = ['1.10', '2.20', '3.30'].map((v) => Money.of(v, 'MAD'));
    expect(sum(items, 'MAD').toString()).toBe('6.60');
  });
});

describe('Money.allocate', () => {
  it('répartit 100,00 en trois parts sans perte de centime', () => {
    const parts = Money.of('100', 'MAD').allocate(['1', '1', '1']);
    expect(parts.map((p) => p.toString())).toEqual(['33.34', '33.33', '33.33']);
    expect(sum(parts, 'MAD').toString()).toBe('100.00');
  });

  it('respecte des ratios inégaux et ignore les ratios nuls pour le reliquat', () => {
    const parts = Money.of('0.05', 'MAD').allocate(['0', '3', '7']);
    expect(parts.map((p) => p.toString())).toEqual(['0.00', '0.02', '0.03']);
    expect(sum(parts, 'MAD').toString()).toBe('0.05');
  });

  it('gère les montants négatifs et les devises à 3 décimales', () => {
    const negative = Money.of('-10', 'MAD').allocate(['1', '2']);
    // Symétrique du cas positif (10 → 3,34 + 6,66) : le reliquat va aux premières parts.
    expect(negative.map((p) => p.toString())).toEqual(['-3.34', '-6.66']);
    const tnd = Money.of('1', 'TND').allocate(['1', '1', '1']);
    expect(tnd.map((p) => p.toString())).toEqual(['0.334', '0.333', '0.333']);
  });

  it('conserve la précision de stockage si le montant a plus de décimales que la devise', () => {
    const parts = Money.of('0.0010', 'MAD').allocate(['1', '1', '1']);
    expect(parts.map((p) => p.toStorageString())).toEqual(['0.0004', '0.0003', '0.0003']);
  });

  it('refuse des ratios invalides', () => {
    const amount = Money.of('10', 'MAD');
    expectMoneyError(() => amount.allocate([]), 'INVALID_ALLOCATION');
    expectMoneyError(() => amount.allocate(['-1', '2']), 'INVALID_ALLOCATION');
    expectMoneyError(() => amount.allocate(['0', '0']), 'INVALID_ALLOCATION');
  });
});

describe('Money.convert', () => {
  it('convertit avec un taux explicite et arrondit à 4 décimales', () => {
    const converted = Money.of('100', 'EUR').convert('10.8547', 'MAD');
    expect(converted.currency).toBe('MAD');
    expect(converted.toStorageString()).toBe('1085.4700');
    expect(Money.of('0.33', 'USD').convert('9.87654321', 'MAD').toStorageString()).toBe('3.2593');
  });

  it('accepte un taux sous forme de Decimal et convertit les montants négatifs', () => {
    expect(Money.of('-50', 'EUR').convert(new Decimal('10.5'), 'MAD').toString()).toBe('-525.00');
  });

  it('refuse un taux nul, négatif ou invalide', () => {
    expectMoneyError(() => Money.of('1', 'EUR').convert('0', 'MAD'), 'INVALID_AMOUNT');
    expectMoneyError(() => Money.of('1', 'EUR').convert('-1', 'MAD'), 'INVALID_AMOUNT');
    expectMoneyError(() => Money.of('1', 'EUR').convert('abc', 'MAD'), 'INVALID_AMOUNT');
    expectMoneyError(() => Money.of('1', 'EUR').convert('1', 'MADX'), 'INVALID_CURRENCY');
  });

  it('refuse une « conversion » vers la même devise avec un taux différent de 1', () => {
    expect(Money.of('5', 'MAD').convert('1', 'MAD').toString()).toBe('5.00');
    expectMoneyError(() => Money.of('5', 'MAD').convert('2', 'MAD'), 'CURRENCY_MISMATCH');
  });
});
