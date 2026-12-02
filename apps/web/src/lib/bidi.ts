// Isolats bidirectionnels (FSI … PDI) : un montant négatif, un nom latin ou une date gardent
// leur ordre à l'intérieur d'une phrase arabe. Construits par code : aucun caractère invisible
// littéral dans le source.
const FSI = String.fromCharCode(0x2068);
const PDI = String.fromCharCode(0x2069);

/** Isole chaque valeur textuelle ; « none » (sélecteur ICU de la référence) reste intact. */
export function isolateValues<T extends Record<string, unknown>>(values: T): T {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      typeof value === 'string' && value !== 'none' ? `${FSI}${value}${PDI}` : value,
    ]),
  ) as T;
}
