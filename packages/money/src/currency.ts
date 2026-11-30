import { MoneyError } from './errors.js';

/** Code devise ISO 4217 (trois lettres majuscules). */
export type CurrencyCode = string & { readonly __brand: 'CurrencyCode' };

/**
 * Nombre de décimales (unités mineures) des devises dont l'exposant diffère de 2.
 * Source : ISO 4217. Toute devise absente de cette table a 2 décimales.
 */
const MINOR_UNITS_EXCEPTIONS: Readonly<Record<string, number>> = {
  BHD: 3,
  BIF: 0,
  CLP: 0,
  DJF: 0,
  GNF: 0,
  IQD: 3,
  ISK: 0,
  JOD: 3,
  JPY: 0,
  KMF: 0,
  KRW: 0,
  KWD: 3,
  LYD: 3,
  OMR: 3,
  PYG: 0,
  RWF: 0,
  TND: 3,
  UGX: 0,
  UYI: 0,
  VND: 0,
  VUV: 0,
  XAF: 0,
  XOF: 0,
  XPF: 0,
};

const CURRENCY_PATTERN = /^[A-Z]{3}$/;

export function isCurrencyCode(value: string): value is CurrencyCode {
  return CURRENCY_PATTERN.test(value);
}

/** Valide et normalise un code devise. Lève `INVALID_CURRENCY` si le format est incorrect. */
export function currency(value: string): CurrencyCode {
  const normalized = value.trim().toUpperCase();
  if (!isCurrencyCode(normalized)) {
    throw new MoneyError('INVALID_CURRENCY', `Code devise ISO 4217 invalide : "${value}"`);
  }
  return normalized;
}

/** Nombre de décimales d'affichage/règlement de la devise (ex. MAD → 2, TND → 3, JPY → 0). */
export function minorUnits(code: CurrencyCode): number {
  return MINOR_UNITS_EXCEPTIONS[code] ?? 2;
}
