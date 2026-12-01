import { currency as toCurrency, minorUnits } from './currency.js';
import { Decimal, type DecimalInput, RoundingMode } from './decimal.js';
import { MoneyError } from './errors.js';
import { Money } from './money.js';

export interface DocumentTotals {
  subtotal: Money;
  taxAmount: Money;
  total: Money;
}

/**
 * Totaux d'un document à partir du montant HT et du taux de TVA en pourcentage (ex. « 20 »).
 * La TVA est arrondie aux unités mineures de la devise (HALF_UP), puis TTC = HT + TVA :
 * le total est toujours exactement la somme des deux montants affichés.
 * Taux usuels au Maroc : 0, 7, 10, 14 et 20 %.
 */
export function computeDocumentTotals(
  subtotal: DecimalInput,
  taxRatePercent: DecimalInput,
  currencyCode: string,
): DocumentTotals {
  const code = toCurrency(currencyCode);
  const ht = Money.of(subtotal, code);
  if (ht.isNegative())
    throw new MoneyError('INVALID_AMOUNT', 'Le montant HT doit être positif ou nul');
  const rate =
    typeof taxRatePercent === 'string' ? new Decimal(taxRatePercent.trim()) : taxRatePercent;
  if (!rate.isFinite() || rate.isNegative() || rate.greaterThan(100) || rate.decimalPlaces() > 2) {
    throw new MoneyError('INVALID_AMOUNT', 'Taux de TVA invalide (0 à 100 %, au plus 2 décimales)');
  }
  const tax = Money.of(
    ht.amount.times(rate).dividedBy(100).toDecimalPlaces(minorUnits(code), RoundingMode.HALF_UP),
    code,
  );
  return { subtotal: ht, taxAmount: tax, total: ht.plus(tax) };
}
