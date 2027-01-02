import { GameConfig } from '../GameConfig';
import { CARS, OBSTACLES, type CarDef, type ObstacleDef, type ObstacleKind } from '../environment/layout';
import type { PlayerController } from '../player/PlayerController';
import type { TrickSystem } from '../player/TrickSystem';
import type { ScoreSystem } from './ScoreSystem';

const K = GameConfig.collision, S = GameConfig.score;

const BOX: Record<ObstacleKind | 'car', { hl: number; hw: number; h: number }> = {
  cone: { hl: 0.22, hw: 0.24, h: 0.62 },
  barrier: { hl: 0.25, hw: 1.05, h: 0.85 },
  rock: { hl: 0.5, hw: 0.6, h: 0.7 },
  car: { hl: 2.1, hw: 0.92, h: 1.3 },
};

export interface Obstacle extends ObstacleDef {
  id: string;
  /** Seconds since it was knocked over, or -1. */
  hitAge: number;
  hitDir: number;
  hitSpeed: number;
}
export interface Car extends CarDef { id: string; active: boolean; pos: number; minGap: number; passed: boolean; touched: boolean }

/** Obstacles, traffic, and everything that happens when the rider meets (or clears) them. */
export class CollisionSystem {
  obstacles: Obstacle[] = OBSTACLES.map((o, i) => ({ ...o, id: `${o.kind}${i}`, hitAge: -1, hitDir: 0, hitSpeed: 0 }));
  cars: Car[] = CARS.map((c, i) => ({ ...c, id: `car${i}`, active: false, pos: c.s, minGap: 99, passed: false, touched: false }));

  constructor(private player: PlayerController, private tricks: TrickSystem, private score: ScoreSystem) {}

  update(dt: number) {
    const p = this.player;
    for (const o of this.obstacles) {
      if (o.hitAge >= 0) { o.hitAge += dt; continue; }
      if (Math.abs(o.s - p.s) > 3 || p.bailed) continue;
      const b = BOX[o.kind];
      const ds = Math.abs(o.s - p.s), dd = Math.abs(o.d - p.d);
      if (ds > b.hl + K.playerHalfLength || dd > b.hw + K.playerHalfWidth) continue;
      if (p.h >= b.h) {
        const label = o.kind === 'cone' ? 'Over the cones' : o.kind === 'barrier' ? 'Barrier hop' : 'Rock hop';
        // One reward per row of cones, not one per cone.
        this.tricks.flewOver(`${o.kind}@${o.s}`, { key: `over-${o.kind}`, label, points: S.overObstacle });
      } else if (o.kind === 'cone') {
        o.hitAge = 0; o.hitDir = Math.sign(o.d - p.d) || 1; o.hitSpeed = p.speed;
        if (p.penalty < K.penaltyTime - 0.1) p.hit('cone', K.coneSlow);
      } else if (p.invuln <= 0) {
        p.bail(o.kind === 'rock' ? 'Rock' : 'Barrier');
      }
    }

    const b = BOX.car;
    for (const c of this.cars) {
      if (c.passed) continue;
      if (!c.active) { if (p.s > c.trigger) c.active = true; else continue; }
      c.pos += c.v * dt;
      // Traffic ploughs through cones rather than ghosting past them.
      for (const o of this.obstacles) {
        if (o.kind === 'cone' && o.hitAge < 0 && Math.abs(o.s - c.pos) < b.hl && Math.abs(o.d - c.d) < b.hw + 0.2) {
          o.hitAge = 0; o.hitDir = Math.sign(o.d - c.d) || 1; o.hitSpeed = c.v;
        }
      }
      const rel = c.pos - p.s;
      const ds = Math.abs(rel), dd = Math.abs(c.d - p.d);
      if (ds < b.hl + K.playerHalfLength && !p.bailed) {
        const gap = dd - b.hw - K.playerHalfWidth;
        if (gap < 0) {
          if (p.h >= b.h) this.tricks.flewOver(c.id, { key: 'over-car', label: 'Car hop', points: S.overCar });
          else if (p.invuln <= 0) { c.touched = true; p.bail('Traffic'); }
        } else if (p.h < b.h) c.minGap = Math.min(c.minGap, gap);
      }
      if (rel < -b.hl - 1 && c.minGap < 99) {
        if (!c.touched && !p.bailed && c.minGap < K.nearMiss) {
          this.score.awardOnce(c.id, { key: 'close', label: 'Close call', points: S.closeCall });
        }
        c.minGap = 99; c.touched = true;
      }
      if (rel < -60 || rel > 400) { c.passed = true; c.active = false; }
    }
  }
}
