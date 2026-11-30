import { describe, expect, it } from 'vitest';
import { compact } from './compact';

describe('compact', () => {
  it('retire les valeurs undefined et conserve null, 0 et les chaînes vides', () => {
    expect(compact({ a: undefined, b: null, c: 0, d: '' })).toEqual({ b: null, c: 0, d: '' });
  });
});
