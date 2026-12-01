import { describe, expect, it } from 'vitest';
import {
  FOOTER_NAVIGATION,
  isActivePath,
  MAIN_NAVIGATION,
  NAVIGATION_ITEMS,
  workspaceColor,
} from './navigation-items';

describe('configuration de la navigation', () => {
  it('place les 11 modules en navigation principale et les paramètres en bas', () => {
    expect(MAIN_NAVIGATION.map((i) => i.key)).toEqual([
      'dashboard',
      'transactions',
      'revenues',
      'expenses',
      'customers',
      'suppliers',
      'receivables',
      'payables',
      'budgets',
      'treasury',
      'reports',
    ]);
    expect(FOOTER_NAVIGATION.map((i) => i.key)).toEqual(['settings']);
    expect(new Set(NAVIGATION_ITEMS.map((i) => i.href)).size).toBe(NAVIGATION_ITEMS.length);
  });

  it('active une entrée sur sa page et ses sous-pages uniquement', () => {
    expect(isActivePath('/o/1/settings', '/o/1/settings')).toBe(true);
    expect(isActivePath('/o/1/settings/members', '/o/1/settings')).toBe(true);
    expect(isActivePath('/o/1/settingsx', '/o/1/settings')).toBe(false);
  });

  it('attribue une couleur stable à chaque espace de travail', () => {
    expect(workspaceColor('abc')).toBe(workspaceColor('abc'));
    expect(workspaceColor('abc')).toMatch(/^#[0-9a-f]{6}$/);
  });
});
