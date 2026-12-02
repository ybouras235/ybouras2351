import { type AgedBalanceDto, type ForecastDto } from '@financepilot/contracts';
import { describe, expect, it } from 'vitest';
import { buildAlerts, isoWeek } from './alert-rules';

const doc = (id: string, daysPastDue: number) => ({
  id,
  reference: id,
  counterparty: { id: 'c', name: 'Tiers' },
  issueDate: '2026-11-01',
  dueDate: '2026-11-20',
  currency: 'MAD',
  total: '100.00',
  remaining: '100.00',
  daysPastDue,
});
const aged = (docs: ReturnType<typeof doc>[]) => ({ documents: docs }) as unknown as AgedBalanceDto;
const empty = aged([]);
const sources = {
  organizationId: 'org',
  baseCurrency: 'MAD',
  invoices: empty,
  bills: empty,
  budgets: [],
  forecast: null,
};

describe('isoWeek', () => {
  it('calcule la semaine ISO, y compris en début et fin d’année', () => {
    expect(isoWeek('2026-12-02')).toBe('2026-W49');
    expect(isoWeek('2027-01-01')).toBe('2026-W53');
    expect(isoWeek('2026-01-01')).toBe('2026-W01');
  });
});

describe('buildAlerts', () => {
  it('ne signale que les 7 premiers jours de retard', () => {
    const alerts = buildAlerts({
      ...sources,
      invoices: aged([doc('a', 0), doc('b', 1), doc('c', 7), doc('d', 8)]),
    });
    expect(alerts.map((a) => a.dedupeKey)).toEqual([
      'invoice-overdue:b:2026-11-20',
      'invoice-overdue:c:2026-11-20',
    ]);
  });

  it('signale les factures fournisseurs dues dans les 3 jours', () => {
    const alerts = buildAlerts({
      ...sources,
      bills: aged([doc('a', 1), doc('b', 0), doc('c', -3), doc('d', -4)]),
    });
    expect(alerts.map((a) => [a.type, a.params])).toEqual([
      ['BILL_DUE_SOON', expect.objectContaining({ reference: 'b', daysUntilDue: 0 })],
      ['BILL_DUE_SOON', expect.objectContaining({ reference: 'c', daysUntilDue: 3 })],
    ]);
  });

  it('distingue dépassement et seuil d’alerte budgétaire', () => {
    const budget = (status: 'OVER' | 'WARNING' | 'ON_TRACK') => ({
      budget: { id: 'b', name: 'Budget' },
      category: { id: status, name: status, kind: 'EXPENSE' as const },
      period: { index: 0, start: '2026-12-01', end: '2026-12-31' },
      cell: { budget: '100', actual: '120', variance: '20', ratio: '1.2', status },
    });
    const alerts = buildAlerts({
      ...sources,
      budgets: [budget('OVER'), budget('WARNING'), budget('ON_TRACK')],
    });
    expect(alerts.map((a) => [a.type, a.dedupeKey])).toEqual([
      ['BUDGET_EXCEEDED', 'budget:b:OVER:2026-12-01:over'],
      ['BUDGET_WARNING', 'budget:b:WARNING:2026-12-01:warning'],
    ]);
  });

  it('signale une trésorerie faible au plus une fois par semaine, jamais sans comptes', () => {
    const forecast = (startBalance: string | null) =>
      ({
        baseCurrency: 'MAD',
        today: '2026-12-02',
        threshold: null,
        startBalance,
        scenarios: [{ key: 'central', lowBalanceDate: '2026-12-15', minBalance: '-50.00' }],
      }) as unknown as ForecastDto;
    expect(buildAlerts({ ...sources, forecast: forecast('10.00') })).toEqual([
      expect.objectContaining({ type: 'LOW_CASH', dedupeKey: 'low-cash:2026-W49' }),
    ]);
    expect(buildAlerts({ ...sources, forecast: forecast(null) })).toEqual([]);
  });
});
