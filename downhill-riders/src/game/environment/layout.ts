import { track } from './Track';

/** Hand-placed course furniture. d is metres right of the centreline; traffic keeps right. */
export type ObstacleKind = 'cone' | 'barrier' | 'rock';
export interface ObstacleDef { kind: ObstacleKind; s: number; d: number }
export interface RampDef { s: number; d: number; len: number; halfWidth: number; height: number }
export interface CarDef { trigger: number; s: number; d: number; v: number; paint: number }

const row = (kind: ObstacleKind, s: number, from: number, count: number, gap = 1): ObstacleDef[] =>
  Array.from({ length: count }, (_, i) => ({ kind, s, d: from + i * gap }));

export const OBSTACLES: ObstacleDef[] = [
  ...row('cone', 190, 1.2, 4),
  ...row('cone', 385, -4, 4),
  { kind: 'barrier', s: 425, d: 2.6 },
  ...row('rock', 600, 3.1, 2, 1.3),
  ...row('cone', 765, 0.5, 4),
  ...row('cone', 845, -3.5, 4),
  { kind: 'rock', s: 985, d: -2.6 },
  { kind: 'rock', s: 1105, d: 2.9 },
  ...row('cone', 1265, 1, 4),
  { kind: 'barrier', s: 1300, d: -2.7 },
  ...row('rock', 1455, -3.6, 2, 1.4),
  ...row('cone', 1690, 0.5, 4),
  { kind: 'barrier', s: 1745, d: 2.4 },
  { kind: 'rock', s: 1900, d: -2.2 },
  { kind: 'rock', s: 2000, d: 2.6 },
  ...row('cone', 2135, -4, 8),
  { kind: 'barrier', s: 2255, d: -2.8 },
  { kind: 'barrier', s: 2256, d: 2.8 },
  ...row('cone', 2395, 0.6, 4),
];

export const RAMPS: RampDef[] = [
  { s: 455, d: 0, len: 5, halfWidth: 1.9, height: 1.05 },
  { s: 800, d: -1.8, len: 5, halfWidth: 1.9, height: 1.05 },
  { s: 1230, d: 1.8, len: 5, halfWidth: 1.9, height: 1.15 },
  { s: 1625, d: 0, len: 6, halfWidth: 2.1, height: 1.35 },
  { s: 2105, d: 0, len: 6, halfWidth: 2.3, height: 1.35 },
  { s: 2440, d: 0, len: 6, halfWidth: 2.3, height: 1.35 },
];

export const CARS: CarDef[] = [
  { trigger: 250, s: 440, d: -2.6, v: -11, paint: 0 },
  { trigger: 700, s: 940, d: -2.6, v: -12, paint: 1 },
  { trigger: 1000, s: 1090, d: 2.6, v: 9, paint: 2 },
  { trigger: 1340, s: 1600, d: -2.6, v: -12, paint: 1 },
  { trigger: 1560, s: 1850, d: -2.6, v: -13, paint: 0 },
  { trigger: 1780, s: 1880, d: 2.6, v: 8, paint: 2 },
  { trigger: 2150, s: 2400, d: -2.6, v: -11, paint: 1 },
];

export const COURSE_LENGTH = track.finish;

/** Ramp surface height above the road, 0 when not on one. */
export function rampAt(s: number, d: number): { h: number; slope: number } | null {
  for (const r of RAMPS) {
    const t = (s - r.s) / r.len;
    if (t >= 0 && t <= 1 && Math.abs(d - r.d) <= r.halfWidth) {
      // Quadratic kicker: flat entry, steepest at the lip.
      const k = 0.35;
      return { h: r.height * (k * t + (1 - k) * t * t), slope: (r.height / r.len) * (k + 2 * (1 - k) * t) };
    }
  }
  return null;
}
