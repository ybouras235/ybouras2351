/**
 * Dates métier (colonnes DATE) : sans heure, au format AAAA-MM-JJ.
 * Prisma les représente comme des Date à minuit UTC ; ces fonctions évitent tout décalage
 * de fuseau lors des conversions.
 */
export function toBusinessDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function fromBusinessDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

/** Date du jour dans le fuseau de l'organisation (ex. Africa/Casablanca). */
export function todayIn(timezone: string, now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
  return parts; // en-CA formate en AAAA-MM-JJ
}
