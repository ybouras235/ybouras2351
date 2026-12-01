import { createHash } from 'node:crypto';

/**
 * Libellé normalisé pour la comparaison : minuscules, sans accents ni ponctuation, espaces réduits.
 * « Loyer  Décembre. » et « loyer decembre » sont considérés comme identiques.
 */
export function normalizeDescription(description: string): string {
  return description
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, ' ')
    .trim();
}

/**
 * Empreinte de détection des doublons (CDC §4.6, §4.13) : même compte, même date, même montant,
 * même sens, même libellé normalisé et même référence externe.
 * Le montant est attendu à l'échelle de stockage (4 décimales) pour que « 10 » et « 10.00 »
 * produisent la même empreinte.
 */
export function computeDedupHash(input: {
  accountId: string;
  date: string;
  amount: string;
  direction: 'IN' | 'OUT';
  description: string;
  externalRef: string | null;
}): string {
  const parts = [
    input.accountId,
    input.date,
    input.amount,
    input.direction,
    normalizeDescription(input.description),
    (input.externalRef ?? '').trim().toLowerCase(),
  ];
  return createHash('sha256').update(parts.join('|')).digest('hex');
}
