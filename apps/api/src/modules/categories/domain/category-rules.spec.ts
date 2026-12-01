import { CATEGORY_COLORS, isPnlClassAllowed, LOCALES } from '@financepilot/contracts';
import { describe, expect, it } from 'vitest';
import { checkDeletion, checkParent, checkPnlClass } from './category-rules';
import { SYSTEM_CATEGORIES } from './system-categories';

const parent = { id: 'p', kind: 'EXPENSE' as const, parentId: null, archived: false };

describe('checkParent', () => {
  it('accepte un parent de premier niveau, de même nature et actif', () => {
    expect(
      checkParent({ child: { id: null, kind: 'EXPENSE', hasChildren: false }, parent }),
    ).toBeNull();
  });

  it('refuse un parent de nature différente', () => {
    expect(checkParent({ child: { id: null, kind: 'INCOME', hasChildren: false }, parent })).toBe(
      'PARENT_KIND_MISMATCH',
    );
  });

  it('limite l’arborescence à un niveau', () => {
    expect(
      checkParent({
        child: { id: null, kind: 'EXPENSE', hasChildren: false },
        parent: { ...parent, parentId: 'x' },
      }),
    ).toBe('PARENT_DEPTH_EXCEEDED');
    expect(checkParent({ child: { id: 'c', kind: 'EXPENSE', hasChildren: true }, parent })).toBe(
      'PARENT_DEPTH_EXCEEDED',
    );
    expect(checkParent({ child: { id: 'p', kind: 'EXPENSE', hasChildren: false }, parent })).toBe(
      'PARENT_DEPTH_EXCEEDED',
    );
  });

  it('refuse un parent archivé', () => {
    expect(
      checkParent({
        child: { id: null, kind: 'EXPENSE', hasChildren: false },
        parent: { ...parent, archived: true },
      }),
    ).toBe('PARENT_ARCHIVED');
  });
});

describe('checkPnlClass et checkDeletion', () => {
  it('vérifie la compatibilité du classement', () => {
    expect(checkPnlClass('INCOME', 'REVENUE')).toBeNull();
    expect(checkPnlClass('INCOME', 'TAX')).toBe('PNL_CLASS_INCOMPATIBLE');
  });

  it('ne supprime ni une catégorie système, ni un parent, ni une catégorie utilisée', () => {
    expect(checkDeletion({ isSystem: true, hasChildren: false, inUse: false })).toBe(
      'SYSTEM_CATEGORY_NOT_DELETABLE',
    );
    expect(checkDeletion({ isSystem: false, hasChildren: true, inUse: false })).toBe(
      'CATEGORY_HAS_CHILDREN',
    );
    expect(checkDeletion({ isSystem: false, hasChildren: false, inUse: true })).toBe(
      'CATEGORY_IN_USE',
    );
    expect(checkDeletion({ isSystem: false, hasChildren: false, inUse: false })).toBeNull();
  });
});

describe('catalogue des catégories système', () => {
  it('a des clés uniques, des classements cohérents, des couleurs valides et des noms dans les 3 langues', () => {
    expect(new Set(SYSTEM_CATEGORIES.map((c) => c.key)).size).toBe(SYSTEM_CATEGORIES.length);
    for (const category of SYSTEM_CATEGORIES) {
      expect(isPnlClassAllowed(category.kind, category.pnlClass), category.key).toBe(true);
      expect(category.color).toMatch(/^#[0-9a-f]{6}$/);
      for (const locale of LOCALES)
        expect(category.names[locale].length, `${category.key}/${locale}`).toBeGreaterThan(0);
    }
    // Les noms sont uniques par nature dans chaque langue (contrainte d'unicité en base).
    for (const locale of LOCALES) {
      for (const kind of ['INCOME', 'EXPENSE'] as const) {
        const names = SYSTEM_CATEGORIES.filter((c) => c.kind === kind).map((c) =>
          c.names[locale].toLowerCase(),
        );
        expect(new Set(names).size).toBe(names.length);
      }
    }
    expect(CATEGORY_COLORS.length).toBeGreaterThan(0);
  });

  it('permet de calculer le résultat brut dès le départ (au moins un coût direct)', () => {
    expect(SYSTEM_CATEGORIES.some((c) => c.pnlClass === 'COST_OF_SALES')).toBe(true);
    expect(SYSTEM_CATEGORIES.some((c) => c.pnlClass === 'REVENUE')).toBe(true);
  });
});
