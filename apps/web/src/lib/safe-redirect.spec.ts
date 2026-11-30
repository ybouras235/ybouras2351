import { describe, expect, it } from 'vitest';
import { safeRedirect } from './safe-redirect';

describe('safeRedirect', () => {
  it('accepte un chemin interne', () => {
    expect(safeRedirect('/invitation')).toBe('/invitation');
    expect(safeRedirect('/o/123/dashboard?x=1')).toBe('/o/123/dashboard?x=1');
  });

  it.each([
    undefined,
    null,
    '',
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    'javascript:alert(1)',
  ])('refuse %s', (value) => {
    expect(safeRedirect(value)).toBe('/');
  });
});
