import { currency as toCurrency, minorUnits, type CurrencyCode } from './currency.js';
import { Decimal, RoundingMode, type DecimalInput } from './decimal.js';
import { MoneyError } from './errors.js';

/** Échelle de stockage des montants en base : NUMERIC(19,4). */
export const STORAGE_SCALE = 4;
/** Valeur absolue maximale représentable en NUMERIC(19,4) : 10^15 − 0,0001. */
export const MAX_ABSOLUTE_AMOUNT = new Decimal('999999999999999.9999');

export interface MoneyJson {
  amount: string;
  currency: string;
}

/**
 * Montant monétaire immuable, en précision décimale exacte, associé à une devise.
 *
 * Invariants :
 * - jamais construit depuis un `number` (pas de flottant binaire) ;
 * - au plus 4 décimales (échelle de stockage) ;
 * - les opérations entre devises différentes lèvent `CURRENCY_MISMATCH`.
 */
export class Money {
  private constructor(
    public readonly amount: Decimal,
    public readonly currency: CurrencyCode,
  ) {}

  /** Construit un montant. Lève une erreur si plus de 4 décimales ou hors plage NUMERIC(19,4). */
  static of(amount: DecimalInput, currencyCode: string): Money {
    const value = toDecimal(amount);
    if (value.decimalPlaces() > STORAGE_SCALE) {
      throw new MoneyError(
        'INVALID_AMOUNT',
        `Un montant ne peut pas avoir plus de ${STORAGE_SCALE} décimales : ${value.toFixed()}`,
      );
    }
    return Money.create(value, toCurrency(currencyCode));
  }

  static zero(currencyCode: string): Money {
    return Money.create(new Decimal(0), toCurrency(currencyCode));
  }

  /** Reconstruit un montant depuis sa forme sérialisée `{ amount, currency }`. */
  static fromJSON(json: MoneyJson): Money {
    return Money.of(json.amount, json.currency);
  }

  private static create(value: Decimal, code: CurrencyCode): Money {
    if (value.abs().greaterThan(MAX_ABSOLUTE_AMOUNT)) {
      throw new MoneyError('AMOUNT_OUT_OF_RANGE', `Montant hors plage : ${value.toFixed()}`);
    }
    // Normalise -0 en 0 pour que l'égalité et la sérialisation soient stables.
    return new Money(value.isZero() ? new Decimal(0) : value, code);
  }

  plus(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.create(this.amount.plus(other.amount), this.currency);
  }

  minus(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.create(this.amount.minus(other.amount), this.currency);
  }

  negate(): Money {
    return Money.create(this.amount.negated(), this.currency);
  }

  abs(): Money {
    return Money.create(this.amount.abs(), this.currency);
  }

  /**
   * Multiplie par un facteur (taux de TVA, quote-part…) et arrondit à l'échelle de stockage.
   * Le facteur est une chaîne ou un Decimal : jamais un `number`.
   */
  times(factor: DecimalInput, rounding: RoundingMode = RoundingMode.HALF_UP): Money {
    const result = this.amount.times(toDecimal(factor));
    return Money.create(result.toDecimalPlaces(STORAGE_SCALE, rounding), this.currency);
  }

  /**
   * Convertit vers une autre devise avec un taux explicite : 1 unité de la devise courante =
   * `rate` unités de `targetCurrency`. Résultat arrondi à l'échelle de stockage (HALF_UP).
   * C'est la seule façon de passer d'une devise à une autre : aucune conversion implicite.
   */
  convert(rate: DecimalInput, targetCurrency: string): Money {
    const factor = toDecimal(rate);
    if (!factor.isPositive() || factor.isZero()) {
      throw new MoneyError('INVALID_AMOUNT', 'Un taux de change doit être strictement positif');
    }
    const target = toCurrency(targetCurrency);
    if (target === this.currency && !factor.equals(1)) {
      throw new MoneyError(
        'CURRENCY_MISMATCH',
        'Conversion vers la même devise avec un taux différent de 1',
      );
    }
    return Money.create(
      this.amount.times(factor).toDecimalPlaces(STORAGE_SCALE, RoundingMode.HALF_UP),
      target,
    );
  }

  /** Arrondit à `scale` décimales (par défaut : unités mineures de la devise, ex. 2 pour MAD). */
  round(
    scale: number = minorUnits(this.currency),
    rounding: RoundingMode = RoundingMode.HALF_UP,
  ): Money {
    return Money.create(this.amount.toDecimalPlaces(scale, rounding), this.currency);
  }

  /**
   * Répartit le montant selon des ratios, sans perte ni création de centimes :
   * la somme des parts est toujours exactement égale au montant d'origine.
   * Ex. 100,00 MAD / [1, 1, 1] → 33,34 + 33,33 + 33,33.
   */
  allocate(ratios: readonly DecimalInput[]): Money[] {
    if (ratios.length === 0) {
      throw new MoneyError('INVALID_ALLOCATION', 'Au moins un ratio est requis');
    }
    const weights = ratios.map(toDecimal);
    if (weights.some((w) => w.isNegative())) {
      throw new MoneyError('INVALID_ALLOCATION', 'Les ratios doivent être positifs ou nuls');
    }
    const total = weights.reduce((acc, w) => acc.plus(w), new Decimal(0));
    if (total.isZero()) {
      throw new MoneyError(
        'INVALID_ALLOCATION',
        'La somme des ratios doit être strictement positive',
      );
    }

    // Échelle de répartition : celle de la devise, ou l'échelle de stockage si le montant est plus fin.
    const currencyScale = minorUnits(this.currency);
    const scale = this.amount.decimalPlaces() > currencyScale ? STORAGE_SCALE : currencyScale;
    const unit = new Decimal(1).dividedBy(new Decimal(10).pow(scale));
    const sign = this.amount.isNegative() ? -1 : 1;
    const absolute = this.amount.abs();

    const shares = weights.map((w) =>
      absolute.times(w).dividedBy(total).toDecimalPlaces(scale, RoundingMode.DOWN),
    );
    const remainder = absolute.minus(shares.reduce((acc, s) => acc.plus(s), new Decimal(0)));

    // Chaque part arrondie par défaut perd moins d'une unité : le reliquat compte donc moins
    // d'unités qu'il n'y a de parts de poids non nul. On attribue une unité aux premières.
    const remainderUnits = remainder.dividedBy(unit).toNumber();
    const eligible = weights.flatMap((w, index) => (w.isZero() ? [] : [index]));
    const bonus = new Set(eligible.slice(0, remainderUnits));
    const adjusted = shares.map((share, index) => (bonus.has(index) ? share.plus(unit) : share));

    return adjusted.map((s) => Money.create(sign < 0 ? s.negated() : s, this.currency));
  }

  isZero(): boolean {
    return this.amount.isZero();
  }

  isNegative(): boolean {
    return this.amount.isNegative() && !this.amount.isZero();
  }

  isPositive(): boolean {
    return this.amount.greaterThan(0);
  }

  /** Compare deux montants de même devise : -1, 0 ou 1. */
  compare(other: Money): -1 | 0 | 1 {
    this.assertSameCurrency(other);
    return this.amount.comparedTo(other.amount) as -1 | 0 | 1;
  }

  equals(other: Money): boolean {
    return this.currency === other.currency && this.amount.equals(other.amount);
  }

  greaterThan(other: Money): boolean {
    return this.compare(other) > 0;
  }

  lessThan(other: Money): boolean {
    return this.compare(other) < 0;
  }

  /** Représentation de stockage/transport : 4 décimales fixes, ex. « 1234.5000 ». */
  toStorageString(): string {
    return this.amount.toFixed(STORAGE_SCALE);
  }

  /** Représentation à l'échelle de la devise, ex. « 1234.50 » pour MAD. */
  toString(): string {
    return this.amount.toFixed(minorUnits(this.currency), RoundingMode.HALF_UP);
  }

  toJSON(): MoneyJson {
    return { amount: this.toString(), currency: this.currency };
  }

  private assertSameCurrency(other: Money): void {
    if (this.currency !== other.currency) {
      throw new MoneyError(
        'CURRENCY_MISMATCH',
        `Opération impossible entre ${this.currency} et ${other.currency} sans conversion explicite`,
      );
    }
  }
}

/** Additionne une liste de montants d'une même devise. Une liste vide vaut zéro dans `currencyCode`. */
export function sum(items: readonly Money[], currencyCode: string): Money {
  return items.reduce((acc, item) => acc.plus(item), Money.zero(currencyCode));
}

function toDecimal(value: DecimalInput): Decimal {
  if (value instanceof Decimal) {
    if (!value.isFinite()) {
      throw new MoneyError('INVALID_AMOUNT', 'Montant non fini');
    }
    return value;
  }
  // Garde-fou à l'exécution : les appels depuis du JS non typé ne doivent pas passer de `number`.
  if (typeof value !== 'string') {
    throw new MoneyError(
      'INVALID_AMOUNT',
      'Un montant doit être fourni sous forme de chaîne ou de Decimal',
    );
  }
  const trimmed = value.trim();
  if (!/^[-+]?\d+(\.\d+)?$/.test(trimmed)) {
    throw new MoneyError('INVALID_AMOUNT', `Montant invalide : "${value}"`);
  }
  return new Decimal(trimmed);
}
