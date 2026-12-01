import { describe, expect, it } from 'vitest';
import { agingBucket, daysPastDue, scheduleBucket } from './aging';

describe('balance âgée et échéancier', () => {
  it('calcule les jours de retard', () => {
    expect(daysPastDue('2026-11-30', '2026-12-01')).toBe(1);
    expect(daysPastDue('2026-12-01', '2026-12-01')).toBe(0);
    expect(daysPastDue('2027-01-10', '2026-12-01')).toBe(-40);
  });

  it('classe aux bornes exactes des tranches', () => {
    expect([0, 1, 30, 31, 60, 61, 90, 91, -5].map(agingBucket)).toEqual([
      'notDue',
      'd1to30',
      'd1to30',
      'd31to60',
      'd31to60',
      'd61to90',
      'd61to90',
      'over90',
      'notDue',
    ]);
    expect([1, 0, -7, -8, -30, -31, -60, -61].map(scheduleBucket)).toEqual([
      'overdue',
      'next7',
      'next7',
      'd8to30',
      'd8to30',
      'd31to60',
      'd31to60',
      'later',
    ]);
  });
});
