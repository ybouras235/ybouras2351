import { describe, expect, it } from 'vitest';
import { dashboardQuerySchema } from './dashboard.js';

describe('dashboardQuerySchema', () => {
  it('par défaut : mois en cours comparé à la période précédente', () => {
    expect(dashboardQuerySchema.parse({})).toEqual({ period: 'month', compare: 'previous' });
  });

  it('exige des bornes cohérentes pour une période personnalisée', () => {
    expect(dashboardQuerySchema.safeParse({ period: 'custom' }).success).toBe(false);
    expect(
      dashboardQuerySchema.safeParse({ period: 'custom', from: '2026-03-01', to: '2026-02-01' })
        .success,
    ).toBe(false);
    expect(
      dashboardQuerySchema.safeParse({ period: 'custom', from: '2020-01-01', to: '2026-01-01' })
        .success,
    ).toBe(false);
    expect(
      dashboardQuerySchema.parse({ period: 'custom', from: '2026-01-01', to: '2026-03-31' }),
    ).toMatchObject({ from: '2026-01-01', to: '2026-03-31' });
  });

  it('ignore les dates vides et refuse une période inconnue', () => {
    expect(dashboardQuerySchema.parse({ period: 'year', from: '', to: '' })).toEqual({
      period: 'year',
      compare: 'previous',
    });
    expect(dashboardQuerySchema.safeParse({ period: 'decade' }).success).toBe(false);
  });
});
