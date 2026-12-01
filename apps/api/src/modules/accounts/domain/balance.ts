import { Money } from '@financepilot/money';

/**
 * Solde d'un compte (CDC §4.7, §5) :
 *   solde initial + Σ entrées validées − Σ sorties validées,
 * pour les écritures datées entre la date du solde initial et la date de calcul.
 * Les totaux sont calculés en base (SUM sur NUMERIC, exact) et combinés ici en décimal.
 */
export function computeBalance(input: {
  currency: string;
  openingBalance: string;
  totalIn: string;
  totalOut: string;
}): Money {
  const { currency } = input;
  return Money.of(input.openingBalance, currency)
    .plus(Money.of(input.totalIn, currency))
    .minus(Money.of(input.totalOut, currency));
}
