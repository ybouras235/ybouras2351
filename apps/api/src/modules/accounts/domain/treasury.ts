import { type TreasurySummaryDto } from '@financepilot/contracts';
import { Money, sum } from '@financepilot/money';

export interface TreasuryAccount {
  currency: string;
  /** Solde du compte en chaîne décimale (stockage). */
  balance: string;
}

export interface TreasuryRate {
  rate: string;
  rateDate: string;
}

/**
 * Trésorerie disponible (§5) : somme des soldes des comptes actifs, en devise de base.
 *
 * Règle (§10, §13.2) : on n'additionne jamais deux devises sans conversion explicite. Un compte
 * dans une devise sans taux disponible est exclu du total et sa devise est signalée : le total
 * est alors présenté comme incomplet, jamais faussé.
 */
export function computeTreasury(input: {
  baseCurrency: string;
  asOf: string;
  accounts: readonly TreasuryAccount[];
  /** Dernier taux connu à la date asOf, par devise (1 devise = rate devise de base). */
  rates: ReadonlyMap<string, TreasuryRate>;
}): TreasurySummaryDto {
  const { baseCurrency, asOf, accounts, rates } = input;
  const currencies = [...new Set(accounts.map((a) => a.currency))].sort((a, b) =>
    a === baseCurrency ? -1 : b === baseCurrency ? 1 : a.localeCompare(b),
  );

  const byCurrency = currencies.map((currency) => {
    const subset = accounts.filter((a) => a.currency === currency);
    const amount = sum(
      subset.map((a) => Money.of(a.balance, currency)),
      currency,
    );
    const rate =
      currency === baseCurrency ? { rate: '1', rateDate: asOf } : (rates.get(currency) ?? null);
    const converted = rate ? amount.convert(rate.rate, baseCurrency) : null;
    return {
      currency,
      amount: amount.toString(),
      accountCount: subset.length,
      converted: converted?.toString() ?? null,
      rate: currency === baseCurrency ? null : (rate?.rate ?? null),
      rateDate: currency === baseCurrency ? null : (rate?.rateDate ?? null),
      convertedMoney: converted,
    };
  });

  const convertible = byCurrency.flatMap((row) => (row.convertedMoney ? [row.convertedMoney] : []));
  return {
    baseCurrency,
    asOf,
    total: accounts.length === 0 ? null : sum(convertible, baseCurrency).toString(),
    byCurrency: byCurrency.map(({ convertedMoney: _omit, ...row }) => row),
    unconvertedCurrencies: byCurrency
      .filter((row) => row.convertedMoney === null)
      .map((row) => row.currency),
  };
}
