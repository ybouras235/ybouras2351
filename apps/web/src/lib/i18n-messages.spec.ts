import { describe, expect, it } from 'vitest';
import ar from '../../messages/ar.json';
import en from '../../messages/en.json';
import fr from '../../messages/fr.json';
import { NAVIGATION_ITEMS, navigationItem } from './navigation-items';

/** Liste toutes les clés « a.b.c » d'un catalogue de messages. */
function keysOf(messages: object, prefix = ''): string[] {
  return Object.entries(messages).flatMap(([key, value]) =>
    typeof value === 'object' && value !== null
      ? keysOf(value as object, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );
}

describe('catalogues de traduction', () => {
  const reference = keysOf(fr).sort();

  it.each([
    ['en', en],
    ['ar', ar],
  ])('%s contient exactement les mêmes clés que fr', (_locale, messages) => {
    expect(keysOf(messages).sort()).toEqual(reference);
  });

  it('ne contient aucune traduction vide', () => {
    for (const messages of [fr, en, ar]) {
      for (const key of keysOf(messages)) {
        const value = key
          .split('.')
          .reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], messages);
        expect(value, key).not.toBe('');
      }
    }
  });
});

describe('navigation principale', () => {
  it('contient les 12 entrées du cahier des charges, chacune traduite', () => {
    expect(NAVIGATION_ITEMS).toHaveLength(12);
    for (const { key } of NAVIGATION_ITEMS) {
      expect(fr.nav).toHaveProperty(key);
      expect(fr.sections).toHaveProperty(key);
    }
  });

  it('retrouve une entrée par sa clé et refuse une clé inconnue', () => {
    expect(navigationItem('treasury').href).toBe('/treasury');
    expect(() => navigationItem('unknown' as never)).toThrow('Section inconnue');
  });
});
