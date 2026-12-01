import { describe, expect, it } from 'vitest';
import { forecastQuerySchema, reportQuerySchema } from './forecast.js';
import { updateOrganizationSchema } from './organizations.js';
import { outstandingQuerySchema } from './receivables.js';

describe('prévision et rapports', () => {
  it('horizon de prévision : 90 jours par défaut, date exigée pour un horizon personnalisé', () => {
    expect(forecastQuerySchema.parse({})).toEqual({ horizon: '90' });
    expect(forecastQuerySchema.safeParse({ horizon: 'custom' }).success).toBe(false);
    expect(forecastQuerySchema.parse({ horizon: 'custom', to: '2027-03-01' })).toEqual({
      horizon: 'custom',
      to: '2027-03-01',
    });
    expect(forecastQuerySchema.parse({ horizon: '30', to: '' })).toEqual({ horizon: '30' });
    expect(forecastQuerySchema.safeParse({ horizon: '45' }).success).toBe(false);
  });

  it('rapport : format JSON par défaut, période personnalisée cohérente, budget facultatif', () => {
    expect(reportQuerySchema.parse({})).toEqual({ period: 'month', format: 'json', locale: 'fr' });
    expect(reportQuerySchema.safeParse({ period: 'custom', from: '2026-03-01' }).success).toBe(
      false,
    );
    expect(
      reportQuerySchema.safeParse({ period: 'custom', from: '2026-03-31', to: '2026-03-01' })
        .success,
    ).toBe(false);
    expect(
      reportQuerySchema.parse({
        period: 'custom',
        from: '2026-03-01',
        to: '2026-03-31',
        budgetId: '',
        format: 'pdf',
        locale: 'ar',
      }),
    ).toEqual({
      period: 'custom',
      from: '2026-03-01',
      to: '2026-03-31',
      format: 'pdf',
      locale: 'ar',
    });
    expect(reportQuerySchema.safeParse({ format: 'docx' }).success).toBe(false);
  });

  it('seuil d’alerte de trésorerie positif ou nul (null pour le retirer) ; balance âgée des créances par défaut', () => {
    expect(updateOrganizationSchema.parse({ lowCashThreshold: '50000.00' })).toEqual({
      lowCashThreshold: '50000.00',
    });
    expect(updateOrganizationSchema.parse({ lowCashThreshold: null })).toEqual({
      lowCashThreshold: null,
    });
    expect(updateOrganizationSchema.safeParse({ lowCashThreshold: '-1' }).success).toBe(false);
    expect(outstandingQuerySchema.parse({})).toEqual({ kind: 'INVOICE' });
  });
});
