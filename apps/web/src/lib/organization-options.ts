/** Devises proposées en premier (marché de lancement), avant la liste ISO complète. */
export const PREFERRED_CURRENCIES = ['MAD', 'EUR', 'USD'] as const;

/** Fuseaux proposés ; toute valeur IANA reste acceptée par l'API. */
export const TIMEZONES = [
  'Africa/Casablanca',
  'Europe/Paris',
  'Europe/London',
  'Africa/Tunis',
  'Africa/Algiers',
  'Africa/Dakar',
  'Africa/Abidjan',
  'Asia/Dubai',
  'America/New_York',
  'UTC',
] as const;

export const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

export function monthLabel(month: number, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' }).format(
    Date.UTC(2026, month - 1, 1),
  );
}
