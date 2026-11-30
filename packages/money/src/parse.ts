import { Decimal } from './decimal.js';
import { MoneyError } from './errors.js';

export interface ParseAmountOptions {
  /**
   * Séparateur décimal attendu. À fournir lorsqu'il est connu (ex. paramètre de mapping d'import),
   * car une valeur comme « 1,234 » est ambiguë : 1,234 (fr) ou 1234 (en).
   * Sans indication, un séparateur unique (« , » ou « . ») est interprété comme décimal.
   */
  decimalSeparator?: ',' | '.';
}

const SPACES = /[\s\u00A0\u202F']/g;
const CLEAN_NUMBER = /^\d+(\.\d+)?$/;

/**
 * Convertit une saisie utilisateur ou une cellule d'import en Decimal, sans passer par un flottant.
 *
 * Formats acceptés : « 1234.56 », « 1 234,56 », « 1.234,56 », « 1,234.56 », « -12,5 », « +3 »,
 * « (1 234,56) » (négatif comptable), « 1234,56- » (négatif suffixé).
 */
export function parseAmount(input: string, options: ParseAmountOptions = {}): Decimal {
  let text = input.replace(SPACES, '');
  if (text === '') {
    throw new MoneyError('INVALID_AMOUNT', 'Montant vide');
  }

  let negative = false;
  if (text.startsWith('(') && text.endsWith(')')) {
    negative = true;
    text = text.slice(1, -1);
  } else if (text.endsWith('-')) {
    negative = true;
    text = text.slice(0, -1);
  }
  if (text.startsWith('-') || text.startsWith('+')) {
    if (negative && text.startsWith('-')) {
      throw new MoneyError('INVALID_AMOUNT', `Montant invalide : "${input}"`);
    }
    negative = negative || text.startsWith('-');
    text = text.slice(1);
  }

  const normalized = normalizeSeparators(text, options.decimalSeparator, input);
  if (!CLEAN_NUMBER.test(normalized)) {
    throw new MoneyError('INVALID_AMOUNT', `Montant invalide : "${input}"`);
  }

  const value = new Decimal(normalized);
  return negative && !value.isZero() ? value.negated() : value;
}

function normalizeSeparators(text: string, hint: ',' | '.' | undefined, original: string): string {
  const commas = countOf(text, ',');
  const dots = countOf(text, '.');

  let decimalSep: ',' | '.' | null;
  if (hint) {
    decimalSep = hint;
  } else if (commas > 0 && dots > 0) {
    // Le dernier séparateur rencontré est le séparateur décimal.
    decimalSep = text.lastIndexOf(',') > text.lastIndexOf('.') ? ',' : '.';
  } else if (commas === 1) {
    decimalSep = ',';
  } else if (dots === 1) {
    decimalSep = '.';
  } else {
    decimalSep = null; // aucun séparateur, ou séparateur répété = séparateur de milliers
  }

  const thousandsSep = decimalSep === ',' ? '.' : decimalSep === '.' ? ',' : null;
  if (decimalSep !== null && countOf(text, decimalSep) > 1) {
    throw new MoneyError('INVALID_AMOUNT', `Montant invalide : "${original}"`);
  }

  const [integerPart, fractionPart] = (decimalSep === null ? [text] : text.split(decimalSep)) as [
    string,
    string?,
  ];
  const groupSep = thousandsSep ?? (text.includes(',') ? ',' : '.');
  const groups = integerPart.split(groupSep);
  if (groups.length > 1 && !isValidGrouping(groups)) {
    throw new MoneyError('INVALID_AMOUNT', `Séparateurs de milliers incohérents : "${original}"`);
  }

  const integerDigits = groups.join('');
  return fractionPart === undefined ? integerDigits : `${integerDigits}.${fractionPart}`;
}

/** « 1 234 567 » : premier groupe de 1 à 3 chiffres, groupes suivants d'exactement 3 chiffres. */
function isValidGrouping(groups: string[]): boolean {
  return groups.every((group, index) =>
    index === 0 ? /^\d{1,3}$/.test(group) : /^\d{3}$/.test(group),
  );
}

function countOf(text: string, char: string): number {
  let count = 0;
  for (const c of text) {
    if (c === char) count++;
  }
  return count;
}
