import { describe, expect, it } from 'vitest';
import { buckets, granularityFor, resolvePeriod, weekStart } from './periods';

const base = { today: '2026-12-01', fiscalYearStartMonth: 1, compare: true };

describe('resolvePeriod', () => {
  it('périodes calendaires et période précédente calendaire', () => {
    expect(resolvePeriod({ ...base, period: 'today' })).toMatchObject({
      from: '2026-12-01',
      to: '2026-12-01',
      previous: { from: '2026-11-30', to: '2026-11-30' },
      granularity: 'day',
    });
    // Le 1er décembre 2026 est un mardi : la semaine commence le lundi 30 novembre.
    expect(resolvePeriod({ ...base, period: 'week' })).toMatchObject({
      from: '2026-11-30',
      to: '2026-12-06',
      previous: { from: '2026-11-23', to: '2026-11-29' },
    });
    expect(resolvePeriod({ ...base, period: 'month' })).toMatchObject({
      from: '2026-12-01',
      to: '2026-12-31',
      previous: { from: '2026-11-01', to: '2026-11-30' },
    });
    expect(resolvePeriod({ ...base, period: 'quarter' })).toMatchObject({
      from: '2026-10-01',
      to: '2026-12-31',
      previous: { from: '2026-07-01', to: '2026-09-30' },
      granularity: 'week',
    });
    expect(resolvePeriod({ ...base, period: 'year' })).toMatchObject({
      from: '2026-01-01',
      to: '2026-12-31',
      previous: { from: '2025-01-01', to: '2025-12-31' },
      granularity: 'month',
    });
  });

  it('mois précédent sur un changement d’année et fin février bissextile', () => {
    expect(resolvePeriod({ ...base, today: '2028-01-15', period: 'month' }).previous).toEqual({
      from: '2027-12-01',
      to: '2027-12-31',
    });
    expect(resolvePeriod({ ...base, today: '2028-03-10', period: 'month' }).previous).toEqual({
      from: '2028-02-01',
      to: '2028-02-29',
    });
    expect(resolvePeriod({ ...base, today: '2026-02-10', period: 'quarter' }).previous).toEqual({
      from: '2025-10-01',
      to: '2025-12-31',
    });
  });

  it('exercice décalé (juillet → juin)', () => {
    expect(resolvePeriod({ ...base, fiscalYearStartMonth: 7, period: 'fiscalYear' })).toMatchObject(
      {
        from: '2026-07-01',
        to: '2027-06-30',
        previous: { from: '2025-07-01', to: '2026-06-30' },
      },
    );
    expect(
      resolvePeriod({
        ...base,
        today: '2026-03-01',
        fiscalYearStartMonth: 7,
        period: 'fiscalYear',
      }),
    ).toMatchObject({ from: '2025-07-01', to: '2026-06-30' });
  });

  it('période personnalisée : la précédente a la même durée et la précède', () => {
    expect(
      resolvePeriod({ ...base, period: 'custom', from: '2026-03-10', to: '2026-03-19' }),
    ).toMatchObject({ previous: { from: '2026-02-28', to: '2026-03-09' } });
    expect(resolvePeriod({ ...base, period: 'month', compare: false }).previous).toBeNull();
  });
});

describe('regroupements', () => {
  it('choisit la granularité selon la durée', () => {
    expect(granularityFor('2026-01-01', '2026-01-31')).toBe('day');
    expect(granularityFor('2026-01-01', '2026-03-31')).toBe('week');
    expect(granularityFor('2026-01-01', '2026-04-10')).toBe('month');
  });

  it('découpe en semaines ISO et en mois tronqués aux bornes', () => {
    expect(weekStart('2026-12-06')).toBe('2026-11-30');
    expect(buckets('2026-12-02', '2026-12-15', 'week')).toEqual([
      { start: '2026-12-02', end: '2026-12-06' },
      { start: '2026-12-07', end: '2026-12-13' },
      { start: '2026-12-14', end: '2026-12-15' },
    ]);
    expect(buckets('2026-01-15', '2026-03-10', 'month')).toEqual([
      { start: '2026-01-15', end: '2026-01-31' },
      { start: '2026-02-01', end: '2026-02-28' },
      { start: '2026-03-01', end: '2026-03-10' },
    ]);
    expect(buckets('2026-12-01', '2026-12-03', 'day')).toHaveLength(3);
  });
});
