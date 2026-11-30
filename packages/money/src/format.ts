import { minorUnits } from './currency.js';
import { type Money } from './money.js';

export interface FormatMoneyOptions {
  /** Afficher le code ISO (« MAD ») plutôt qu'un symbole localisé. Par défaut : true. */
  currencyDisplay?: 'code' | 'symbol' | 'narrowSymbol' | 'name';
  /** Forcer l'affichage du signe (« +1 200,00 »). */
  signDisplay?: 'auto' | 'always' | 'exceptZero' | 'never';
}

/**
 * Formate un montant pour l'affichage selon la locale (fr-MA, en, ar-MA…).
 * La valeur est transmise à Intl sous forme de chaîne : aucune conversion en flottant.
 */
export function formatMoney(
  money: Money,
  locale: string,
  options: FormatMoneyOptions = {},
): string {
  const digits = minorUnits(money.currency);
  const formatter = new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: money.currency,
    currencyDisplay: options.currencyDisplay ?? 'code',
    signDisplay: options.signDisplay ?? 'auto',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
    roundingMode: 'halfExpand',
  });
  // Intl.NumberFormat accepte les chaînes décimales (ES2023) sans perte de précision.
  return formatter.format(money.toString() as `${number}`);
}
