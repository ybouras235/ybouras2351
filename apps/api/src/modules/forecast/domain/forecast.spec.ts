import { Money } from '@financepilot/money';
import { describe, expect, it } from 'vitest';
import { expectedDate, forecastPoints, type ForecastInput, projectScenario } from './forecast';

const mad = (v: string) => Money.of(v, 'MAD');
const today = '2026-12-01';
const input = (overrides: Partial<ForecastInput> = {}): ForecastInput => ({
  today,
  to: '2026-12-31',
  currency: 'MAD',
  startBalance: mad('10000'),
  threshold: null,
  known: [],
  basisIn: mad('0'),
  basisOut: mad('0'),
  basisDays: 90,
  ...overrides,
});

describe('dates attendues des échéances', () => {
  const receivable = (dueDate: string) => ({
    kind: 'receivable' as const,
    dueDate,
    amount: mad('100'),
  });
  it('créance à venir : à l’échéance, ou 30 jours plus tard en scénario prudent', () => {
    expect(expectedDate(receivable('2026-12-10'), today, 'central')).toBe('2026-12-10');
    expect(expectedDate(receivable('2026-12-10'), today, 'prudent')).toBe('2027-01-09');
  });
  it('créance en retard : aujourd’hui, dans 15 ou 30 jours, exclue au-delà de 90 jours de retard (prudent)', () => {
    expect(expectedDate(receivable('2026-11-01'), today, 'optimistic')).toBe(today);
    expect(expectedDate(receivable('2026-11-01'), today, 'central')).toBe('2026-12-16');
    expect(expectedDate(receivable('2026-11-01'), today, 'prudent')).toBe('2026-12-31');
    expect(expectedDate(receivable('2026-08-01'), today, 'prudent')).toBeNull();
    expect(expectedDate(receivable('2026-08-01'), today, 'central')).toBe('2026-12-16');
  });
  it('dette : à l’échéance, ou aujourd’hui si elle est dépassée', () => {
    expect(
      expectedDate({ kind: 'payable', dueDate: '2026-11-20', amount: mad('-1') }, today, 'prudent'),
    ).toBe(today);
    expect(
      expectedDate(
        { kind: 'payable', dueDate: '2026-12-20', amount: mad('-1') },
        today,
        'optimistic',
      ),
    ).toBe('2026-12-20');
  });
});

describe('projection', () => {
  it('ajoute les échéances à leur date et les estimations linéaires', () => {
    const result = projectScenario(
      input({
        known: [
          { kind: 'receivable', dueDate: '2026-12-10', amount: mad('5000') },
          { kind: 'payable', dueDate: '2026-12-05', amount: mad('-12000') },
          { kind: 'payable', dueDate: '2027-02-01', amount: mad('-99999') }, // hors horizon
        ],
        basisIn: mad('9000'), // 100 / jour
        basisOut: mad('4500'), // 50 / jour
      }),
      'central',
    );
    expect(result.balances).toHaveLength(31);
    expect(result.balances[0]?.toString()).toBe('10000.00');
    // J+3 (4 déc.) : 10 000 + 3 × 50 net = 10 150 ; J+4 (5 déc.) : − 12 000 + 4 × 50 = −1 800.
    expect(result.balances[3]?.toString()).toBe('10150.00');
    expect(result.balances[4]?.toString()).toBe('-1800.00');
    expect(result.dto).toEqual({
      key: 'central',
      knownIn: '5000.00',
      knownOut: '12000.00',
      estimatedIn: '3000.00',
      estimatedOut: '1500.00',
      endBalance: '4500.00',
      minBalance: '-1800.00',
      minDate: '2026-12-05',
      lowBalanceDate: '2026-12-05',
    });
  });

  it('applique les coefficients des scénarios et le seuil d’alerte', () => {
    const base = input({ basisIn: mad('9000'), basisOut: mad('9000'), threshold: mad('9500') });
    expect(projectScenario(base, 'optimistic').dto).toMatchObject({
      estimatedIn: '3300.00',
      estimatedOut: '2700.00',
      endBalance: '10600.00',
      lowBalanceDate: null,
    });
    expect(projectScenario(base, 'prudent').dto).toMatchObject({
      estimatedIn: '2400.00',
      estimatedOut: '3300.00',
      endBalance: '9100.00',
      lowBalanceDate: '2026-12-18',
    });
  });

  it('produit l’historique réel puis les scénarios', () => {
    const results = {
      optimistic: projectScenario(input({ to: '2026-12-02' }), 'optimistic'),
      central: projectScenario(input({ to: '2026-12-02' }), 'central'),
      prudent: projectScenario(input({ to: '2026-12-02' }), 'prudent'),
    };
    const points = forecastPoints(
      [
        { date: '2026-11-30', balance: mad('9000') },
        { date: today, balance: mad('10000') },
      ],
      today,
      results,
    );
    expect(points.map((p) => [p.date, p.actual, p.central])).toEqual([
      ['2026-11-30', '9000.00', null],
      ['2026-12-01', '10000.00', '10000.00'],
      ['2026-12-02', null, '10000.00'],
    ]);
  });
});
