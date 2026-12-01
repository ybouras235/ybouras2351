import { formatMoney, Money, MoneyError, parseAmount, STORAGE_SCALE } from '@financepilot/money';

/**
 * Locale numérique selon la langue de l'interface.
 * - fr : espace comme séparateur de milliers (« 1 234,56 ») ;
 * - ar : ar-MA, chiffres latins et virgule décimale, usage courant au Maroc.
 */
export function numberLocale(locale: string): string {
  if (locale === 'ar') return 'ar-MA';
  if (locale === 'en') return 'en';
  return 'fr';
}

/** Affiche un montant transporté en chaîne décimale. Aucun calcul : formatage uniquement. */
export function formatAmount(amount: string, currency: string, locale: string): string {
  return formatMoney(Money.of(amount, currency), numberLocale(locale));
}

/**
 * Convertit une saisie utilisateur (« 1 234,56 », « -12.5 », « (300) »…) en chaîne décimale
 * pour l'API, ou null si elle est invalide ou dépasse 4 décimales.
 */
export function parseUserAmount(input: string): string | null {
  try {
    const value = parseAmount(input);
    if (value.decimalPlaces() > STORAGE_SCALE) return null;
    return value.toFixed();
  } catch (error) {
    if (error instanceof MoneyError) return null;
    throw error;
  }
}

/** Saisie d'un taux de change : même analyse, jusqu'à 8 décimales, strictement positif. */
export function parseUserRate(input: string): string | null {
  try {
    const value = parseAmount(input);
    if (value.decimalPlaces() > 8 || !value.greaterThan(0)) return null;
    return value.toFixed();
  } catch (error) {
    if (error instanceof MoneyError) return null;
    throw error;
  }
}

/** Affiche un taux sans zéros superflus, avec le séparateur décimal de la langue (ex. 10,8547). */
export function formatRate(rate: string, locale: string): string {
  const [integer = '0', fraction = ''] = rate.split('.');
  const trimmed = fraction.replace(/0+$/, '');
  const decimal =
    new Intl.NumberFormat(numberLocale(locale))
      .formatToParts(1.5)
      .find((part) => part.type === 'decimal')?.value ?? '.';
  return trimmed ? `${integer}${decimal}${trimmed}` : integer;
}
