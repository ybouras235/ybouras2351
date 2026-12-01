import { describe, expect, it } from 'vitest';
import { parseSidebarPreference } from './sidebar-preference';

describe('parseSidebarPreference', () => {
  it('reconnaît les préférences explicites et retombe sur « auto » sinon', () => {
    expect(parseSidebarPreference('expanded')).toBe('expanded');
    expect(parseSidebarPreference('collapsed')).toBe('collapsed');
    expect(parseSidebarPreference(undefined)).toBe('auto');
    expect(parseSidebarPreference('n’importe quoi')).toBe('auto');
  });
});
