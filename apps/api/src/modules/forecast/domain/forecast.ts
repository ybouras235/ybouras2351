import {
  type ForecastPointDto,
  type ForecastScenario,
  type ForecastScenarioDto,
} from '@financepilot/contracts';
import { Decimal, Money, RoundingMode } from '@financepilot/money';

/** Échéance connue, convertie en devise de base et signée (+ entrée, − sortie). */
export interface KnownFlow {
  kind: 'receivable' | 'payable' | 'scheduled';
  dueDate: string;
  amount: Money;
}

/**
 * Paramètres des scénarios (documentés dans docs/kpi-definitions.md) :
 * - créances : décalage d'encaissement après l'échéance, encaissement des retards, exclusion des
 *   créances douteuses (plus de 90 jours de retard) dans le scénario prudent ;
 * - estimations : coefficients appliqués aux flux moyens observés.
 */
export const SCENARIOS: Record<
  ForecastScenario,
  {
    receivableDelay: number;
    overdueReceivableDelay: number;
    dropOverdueAfter: number | null;
    estimatedIn: string;
    estimatedOut: string;
  }
> = {
  optimistic: {
    receivableDelay: 0,
    overdueReceivableDelay: 0,
    dropOverdueAfter: null,
    estimatedIn: '1.1',
    estimatedOut: '0.9',
  },
  central: {
    receivableDelay: 0,
    overdueReceivableDelay: 15,
    dropOverdueAfter: null,
    estimatedIn: '1',
    estimatedOut: '1',
  },
  prudent: {
    receivableDelay: 30,
    overdueReceivableDelay: 30,
    dropOverdueAfter: 90,
    estimatedIn: '0.8',
    estimatedOut: '1.1',
  },
};

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Date à laquelle une échéance est attendue dans un scénario, ou null si elle en est exclue. */
export function expectedDate(
  flow: KnownFlow,
  today: string,
  scenario: ForecastScenario,
): string | null {
  const rules = SCENARIOS[scenario];
  const late = daysBetween(flow.dueDate, today);
  if (flow.kind !== 'receivable') return flow.dueDate < today ? today : flow.dueDate;
  if (late > 0) {
    if (rules.dropOverdueAfter !== null && late > rules.dropOverdueAfter) return null;
    return addDays(today, rules.overdueReceivableDelay);
  }
  return addDays(flow.dueDate, rules.receivableDelay);
}

export interface ForecastInput {
  today: string;
  to: string;
  currency: string;
  startBalance: Money;
  threshold: Money | null;
  known: readonly KnownFlow[];
  /** Totaux des flux non rattachés observés sur `basisDays` jours (base des estimations). */
  basisIn: Money;
  basisOut: Money;
  basisDays: number;
}

export interface ScenarioResult {
  dto: ForecastScenarioDto;
  /** Solde prévu par jour, de `today` à `to` inclus. */
  balances: Money[];
}

/**
 * Projection quotidienne du solde : solde réel d'aujourd'hui + échéances connues à leur date
 * attendue + estimations linéaires (flux moyens observés × coefficient du scénario).
 */
export function projectScenario(input: ForecastInput, scenario: ForecastScenario): ScenarioResult {
  const rules = SCENARIOS[scenario];
  const days = daysBetween(input.today, input.to);
  const zero = Money.zero(input.currency);
  const byDay = new Map<number, Money>();
  let knownIn = zero;
  let knownOut = zero;
  for (const flow of input.known) {
    const date = expectedDate(flow, input.today, scenario);
    if (date === null || date > input.to) continue;
    const offset = daysBetween(input.today, date);
    byDay.set(offset, (byDay.get(offset) ?? zero).plus(flow.amount));
    if (flow.amount.isNegative()) knownOut = knownOut.plus(flow.amount.abs());
    else knownIn = knownIn.plus(flow.amount);
  }

  // Estimation cumulée au jour k : total observé × k ÷ jours observés × coefficient (exact, puis arrondi).
  const estimate = (total: Money, factor: string, k: number) =>
    input.basisDays <= 0
      ? zero
      : Money.of(
          total.amount
            .times(k)
            .div(input.basisDays)
            .times(new Decimal(factor))
            .toDecimalPlaces(2, RoundingMode.HALF_UP),
          input.currency,
        );

  const balances: Money[] = [];
  let cumulativeKnown = zero;
  for (let k = 0; k <= days; k++) {
    cumulativeKnown = cumulativeKnown.plus(byDay.get(k) ?? zero);
    balances.push(
      input.startBalance
        .plus(cumulativeKnown)
        .plus(estimate(input.basisIn, rules.estimatedIn, k))
        .minus(estimate(input.basisOut, rules.estimatedOut, k)),
    );
  }

  let minIndex = 0;
  balances.forEach((b, i) => {
    if (b.lessThan(balances[minIndex] ?? b)) minIndex = i;
  });
  const floor = input.threshold ?? zero;
  const lowIndex = balances.findIndex((b) => b.lessThan(floor));
  const end = balances.at(-1) ?? input.startBalance;
  return {
    balances,
    dto: {
      key: scenario,
      knownIn: knownIn.round().toString(),
      knownOut: knownOut.round().toString(),
      estimatedIn: estimate(input.basisIn, rules.estimatedIn, days).round().toString(),
      estimatedOut: estimate(input.basisOut, rules.estimatedOut, days).round().toString(),
      endBalance: end.round().toString(),
      minBalance: (balances[minIndex] ?? end).round().toString(),
      minDate: addDays(input.today, minIndex),
      lowBalanceDate: lowIndex < 0 ? null : addDays(input.today, lowIndex),
    },
  };
}

/** Points du graphique : historique réel (avant aujourd'hui) puis les trois scénarios. */
export function forecastPoints(
  history: readonly { date: string; balance: Money | null }[],
  today: string,
  results: Record<ForecastScenario, ScenarioResult>,
): ForecastPointDto[] {
  const past = history
    .filter((h) => h.date < today)
    .map((h) => ({
      date: h.date,
      actual: h.balance?.round().toString() ?? null,
      optimistic: null,
      central: null,
      prudent: null,
    }));
  const future = results.central.balances.map((balance, k) => ({
    date: addDays(today, k),
    actual: k === 0 ? balance.round().toString() : null,
    optimistic: results.optimistic.balances[k]?.round().toString() ?? null,
    central: balance.round().toString(),
    prudent: results.prudent.balances[k]?.round().toString() ?? null,
  }));
  return [...past, ...future];
}
