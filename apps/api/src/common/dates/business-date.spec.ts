import { describe, expect, it } from 'vitest';
import { fromBusinessDate, toBusinessDate, todayIn } from './business-date';

describe('dates métier', () => {
  it('fait l’aller-retour chaîne ↔ Date sans décalage', () => {
    expect(toBusinessDate(fromBusinessDate('2026-02-28'))).toBe('2026-02-28');
  });

  it('calcule « aujourd’hui » dans le fuseau de l’organisation', () => {
    // 30 novembre 23:30 UTC = 1er décembre 08:30 à Tokyo (UTC+9, sans heure d'été).
    const instant = new Date('2026-11-30T23:30:00Z');
    expect(todayIn('Asia/Tokyo', instant)).toBe('2026-12-01');
    expect(todayIn('UTC', instant)).toBe('2026-11-30');
    expect(todayIn('America/New_York', instant)).toBe('2026-11-30');
  });

  it('suit la base IANA pour le Maroc plutôt qu’un décalage codé en dur', () => {
    // Le décalage de Casablanca a changé plusieurs fois (UTC+1, retour à UTC+0 pendant le
    // Ramadan…) : seule la base de fuseaux fait foi. En juillet 2026 : UTC+1.
    expect(todayIn('Africa/Casablanca', new Date('2026-07-15T23:30:00Z'))).toBe('2026-07-16');
  });
});
