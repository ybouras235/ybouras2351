import { numberLocale } from '@/lib/money-format';

/**
 * Les montants arrivent en chaînes décimales calculées par le serveur. Ici, ils ne servent qu'à
 * placer des formes à l'écran : la conversion en nombre est purement graphique, jamais un calcul.
 */
export const toPlot = (amount: string | null): number => (amount === null ? 0 : Number(amount));

/** Graduations « rondes » couvrant [min, max], 0 inclus. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  const low = Math.min(0, min);
  const high = Math.max(0, max);
  if (low === high) return [0];
  const raw = (high - low) / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw;
  const ticks: number[] = [];
  for (let v = Math.floor(low / step) * step; v <= high + step / 2; v += step) {
    ticks.push(Math.round(v * 1e6) / 1e6);
    if (ticks.length > 12) break;
  }
  if ((ticks.at(-1) ?? 0) < high) ticks.push((ticks.at(-1) ?? 0) + step);
  return ticks;
}

/** Graduation d'axe : en entier sous 10 000, compacte au-delà (10 k, 1,2 M). */
export function axisLabel(value: number, locale: string, compact: boolean): string {
  return new Intl.NumberFormat(numberLocale(locale), {
    notation: compact ? 'compact' : 'standard',
    maximumFractionDigits: compact ? 1 : 0,
  }).format(value);
}

/** Libellé court d'un regroupement selon la granularité. */
export function bucketLabel(
  start: string,
  granularity: 'day' | 'week' | 'month',
  locale: string,
): string {
  const date = new Date(`${start}T12:00:00Z`);
  const options: Intl.DateTimeFormatOptions =
    granularity === 'month'
      ? { month: 'short', timeZone: 'UTC' }
      : { day: 'numeric', month: 'short', timeZone: 'UTC' };
  return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-MA' : locale, options).format(date);
}
