import { Money } from '@financepilot/money';

export interface RateRow {
  currency: string;
  rateDate: string;
  rate: string;
}

/**
 * Historique des taux de change d'une organisation (1 devise = rate devise de base).
 * Un montant se convertit avec le dernier taux connu à **sa** date ; sans taux à cette date, il
 * est exclu et sa devise signalée (CDC §10, arbitrage A9) : jamais de conversion implicite.
 */
export class RateBook {
  private readonly byCurrency = new Map<string, { rateDate: string; rate: string }[]>();
  private readonly missing = new Set<string>();

  constructor(
    readonly baseCurrency: string,
    rows: readonly RateRow[],
  ) {
    for (const row of rows) {
      const list = this.byCurrency.get(row.currency) ?? [];
      list.push({ rateDate: row.rateDate, rate: row.rate });
      this.byCurrency.set(row.currency, list);
    }
    for (const list of this.byCurrency.values())
      list.sort((a, b) => a.rateDate.localeCompare(b.rateDate));
  }

  /** Dernier taux connu à la date (incluse), ou null. */
  rateAt(currency: string, date: string): string | null {
    if (currency === this.baseCurrency) return '1';
    const list = this.byCurrency.get(currency);
    if (!list) return null;
    let low = 0;
    let high = list.length - 1;
    let found: string | null = null;
    while (low <= high) {
      const mid = (low + high) >> 1;
      const entry = list[mid];
      if (!entry) break;
      if (entry.rateDate <= date) {
        found = entry.rate;
        low = mid + 1;
      } else high = mid - 1;
    }
    return found;
  }

  /** Convertit en devise de base, ou renvoie null (et mémorise la devise) faute de taux. */
  convert(amount: string, currency: string, date: string): Money | null {
    const value = Money.of(amount, currency);
    if (currency === this.baseCurrency) return value;
    const rate = this.rateAt(currency, date);
    if (rate === null) {
      if (!value.isZero()) this.missing.add(currency);
      return null;
    }
    return value.convert(rate, this.baseCurrency);
  }

  get unconvertedCurrencies(): string[] {
    return [...this.missing].sort();
  }
}
