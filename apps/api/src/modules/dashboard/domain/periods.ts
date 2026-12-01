import { type DashboardGranularity, type DashboardPeriod } from '@financepilot/contracts';

/** Dates métier AAAA-MM-JJ manipulées en UTC : aucun effet de fuseau ni d'heure d'été. */
const toDate = (value: string) => new Date(`${value}T00:00:00Z`);
const fromDate = (value: Date) => value.toISOString().slice(0, 10);

export function addDays(date: string, days: number): string {
  const value = toDate(date);
  value.setUTCDate(value.getUTCDate() + days);
  return fromDate(value);
}

export function daysInclusive(from: string, to: string): number {
  return Math.round((toDate(to).getTime() - toDate(from).getTime()) / 86_400_000) + 1;
}

function monthStart(year: number, month: number): string {
  // month peut déborder (0 → janvier, -1 → décembre de l'année précédente) : Date.UTC normalise.
  return fromDate(new Date(Date.UTC(year, month, 1)));
}

function monthEnd(year: number, month: number): string {
  return fromDate(new Date(Date.UTC(year, month + 1, 0)));
}

/** Lundi de la semaine (ISO) contenant la date. */
export function weekStart(date: string): string {
  const day = toDate(date).getUTCDay(); // 0 = dimanche
  return addDays(date, -((day + 6) % 7));
}

export interface ResolvedPeriod {
  from: string;
  to: string;
  previous: { from: string; to: string } | null;
  granularity: DashboardGranularity;
}

/**
 * Bornes (incluses) de la période demandée, dans le calendrier de l'organisation.
 *
 * Période précédente : pour une période calendaire, la période calendaire qui précède (le mois
 * précédent pour « ce mois ») ; pour une période personnalisée, la période de même durée qui la
 * précède immédiatement.
 */
export function resolvePeriod(input: {
  period: DashboardPeriod;
  today: string;
  fiscalYearStartMonth: number;
  from?: string | undefined;
  to?: string | undefined;
  compare: boolean;
}): ResolvedPeriod {
  const { today } = input;
  const [year, month] = today.split('-').map(Number) as [number, number];
  const m = month - 1;
  let from: string;
  let to: string;
  let previous: { from: string; to: string };

  switch (input.period) {
    case 'today':
      from = to = today;
      previous = { from: addDays(today, -1), to: addDays(today, -1) };
      break;
    case 'week':
      from = weekStart(today);
      to = addDays(from, 6);
      previous = { from: addDays(from, -7), to: addDays(from, -1) };
      break;
    case 'month':
      from = monthStart(year, m);
      to = monthEnd(year, m);
      previous = { from: monthStart(year, m - 1), to: monthEnd(year, m - 1) };
      break;
    case 'quarter': {
      const q = Math.floor(m / 3) * 3;
      from = monthStart(year, q);
      to = monthEnd(year, q + 2);
      previous = { from: monthStart(year, q - 3), to: monthEnd(year, q - 1) };
      break;
    }
    case 'year':
      from = monthStart(year, 0);
      to = monthEnd(year, 11);
      previous = { from: monthStart(year - 1, 0), to: monthEnd(year - 1, 11) };
      break;
    case 'fiscalYear': {
      const start = input.fiscalYearStartMonth - 1;
      const startYear = m >= start ? year : year - 1;
      from = monthStart(startYear, start);
      to = monthEnd(startYear, start + 11);
      previous = {
        from: monthStart(startYear - 1, start),
        to: monthEnd(startYear - 1, start + 11),
      };
      break;
    }
    case 'custom': {
      if (!input.from || !input.to) throw new Error('Période personnalisée sans bornes');
      from = input.from;
      to = input.to;
      const length = daysInclusive(from, to);
      previous = { from: addDays(from, -length), to: addDays(from, -1) };
      break;
    }
  }

  return {
    from,
    to,
    previous: input.compare ? previous : null,
    granularity: granularityFor(from, to),
  };
}

export function granularityFor(from: string, to: string): DashboardGranularity {
  const days = daysInclusive(from, to);
  if (days <= 31) return 'day';
  if (days <= 92) return 'week';
  return 'month';
}

/** Découpe [from, to] en regroupements consécutifs, le premier et le dernier étant tronqués. */
export function buckets(
  from: string,
  to: string,
  granularity: DashboardGranularity,
): { start: string; end: string }[] {
  const result: { start: string; end: string }[] = [];
  let start = from;
  while (start <= to) {
    let end: string;
    if (granularity === 'day') end = start;
    else if (granularity === 'week') end = addDays(weekStart(start), 6);
    else {
      const [y, mo] = start.split('-').map(Number) as [number, number];
      end = monthEnd(y, mo - 1);
    }
    if (end > to) end = to;
    result.push({ start, end });
    start = addDays(end, 1);
  }
  return result;
}
