/**
 * Retire les clés dont la valeur est `undefined` (mise à jour partielle) : avec
 * `exactOptionalPropertyTypes`, Prisma distingue « absent » de « undefined ».
 */
export function compact<T extends object>(value: T): { [K in keyof T]?: Exclude<T[K], undefined> } {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as {
    [K in keyof T]?: Exclude<T[K], undefined>;
  };
}
