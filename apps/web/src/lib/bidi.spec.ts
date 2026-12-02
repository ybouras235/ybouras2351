import { describe, expect, it } from 'vitest';
import { isolateValues } from './bidi';

const FSI = String.fromCharCode(0x2068);
const PDI = String.fromCharCode(0x2069);

describe('isolateValues', () => {
  it('isole les textes sans toucher aux nombres ni au sélecteur « none »', () => {
    expect(isolateValues({ amount: '-8 420,50 MAD', days: 3, reference: 'none' })).toEqual({
      amount: `${FSI}-8 420,50 MAD${PDI}`,
      days: 3,
      reference: 'none',
    });
  });
});
