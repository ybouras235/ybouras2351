import { ISO_4217_CURRENCIES } from '@financepilot/contracts';
import { PREFERRED_CURRENCIES } from './organization-options';

/** Devises proposées : les plus courantes d'abord, puis la liste ISO 4217 complète. */
export const CURRENCY_OPTIONS: readonly string[] = [
  ...PREFERRED_CURRENCIES,
  ...ISO_4217_CURRENCIES.filter(
    (code) => !(PREFERRED_CURRENCIES as readonly string[]).includes(code),
  ),
];

/** Date du jour au format AAAA-MM-JJ, dans le fuseau du navigateur. */
export function todayLocal(): string {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** Ajoute des jours à une date AAAA-MM-JJ (calcul en UTC, sans effet de fuseau). */
export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}
