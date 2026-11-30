import { Decimal as DecimalJs } from 'decimal.js';

/**
 * Instance Decimal isolée, configurée pour la finance :
 * - précision interne large (aucune perte sur NUMERIC(19,4)) ;
 * - arrondi commercial HALF_UP par défaut ;
 * - jamais de notation exponentielle dans les sérialisations.
 */
export const Decimal = DecimalJs.clone({
  precision: 40,
  rounding: DecimalJs.ROUND_HALF_UP,
  toExpNeg: -40,
  toExpPos: 40,
});

export type Decimal = InstanceType<typeof Decimal>;

/** Valeurs acceptées pour construire un montant. Les `number` sont volontairement exclus. */
export type DecimalInput = string | Decimal;

export const RoundingMode = {
  HALF_UP: DecimalJs.ROUND_HALF_UP,
  HALF_EVEN: DecimalJs.ROUND_HALF_EVEN,
  DOWN: DecimalJs.ROUND_DOWN,
  UP: DecimalJs.ROUND_UP,
} as const;

export type RoundingMode = (typeof RoundingMode)[keyof typeof RoundingMode];
