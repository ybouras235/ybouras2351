import { track } from '../environment/Track';
import { RAMPS } from '../environment/layout';
import { clamp } from '../math';
import type { GameWorld } from '../GameLoop';
import type { InputState } from './input';

/** Rides the course on its own: the menu's attract mode, and the end-to-end test rider. */
export class Autopilot {
  private line = 2.2;

  drive(w: GameWorld, input: InputState) {
    const p = w.player;
    const k = track.frame(p.s + 14).kappa;

    // Score candidate lines by how close anything dangerous sits to them.
    let best = -Infinity;
    for (let d = -4; d <= 4.01; d += 0.8) {
      let v = -Math.abs(d - p.d) * 0.35 - Math.abs(d - 1.8) * 0.12;
      for (const o of w.collision.obstacles) {
        const ahead = o.s - p.s;
        if (ahead > 0 && ahead < 42 && o.hitAge < 0) {
          const gap = Math.abs(o.d - d) - (o.kind === 'barrier' ? 1.05 : 0.5);
          if (gap < 1) v -= (1 - gap) * (o.kind === 'cone' ? 2 : 6);
        }
      }
      for (const c of w.collision.cars) {
        const ahead = c.pos - p.s;
        if (c.active && ahead > -3 && ahead < 75 && Math.abs(c.d - d) < 2) v -= 9;
      }
      for (const r of RAMPS) {
        const ahead = r.s - p.s;
        if (ahead > -r.len && ahead < 55) v += Math.abs(d - r.d) < r.halfWidth - 0.6 ? 2.5 : Math.abs(d - r.d) < r.halfWidth + 0.7 ? -3 : 0;
      }
      if (v > best) { best = v; this.line = d; }
    }
    const wantYaw = clamp((this.line - p.d) * 0.16, -0.3, 0.3);
    input.steer = clamp((wantYaw - p.yaw) * 5 + k * 9, -1, 1);
    input.throttle = Math.abs(k) < 0.012 ? 1 : 0;
    input.brake = 0;
    input.slide = Math.abs(k) > 0.0155 && p.speed > 15 && p.grounded;

    input.jump = input.flip = input.spin = false;
    if (p.grounded && !p.onRamp && !p.bailed) {
      for (const o of w.collision.obstacles) {
        const t = (o.s - p.s) / Math.max(p.speed, 1);
        if (t > 0.2 && t < 0.34 && Math.abs(o.d - p.d) < 1.5 && o.hitAge < 0) input.jump = true;
      }
    } else if (!p.grounded) {
      const air = w.tricks.airTime;
      const remaining = (p.vy + Math.sqrt(Math.max(0, p.vy * p.vy + 30 * p.h))) / 15;
      if (air > 0.06 && w.tricks.phase === 'air') {
        if (remaining > 0.78) input.spin = true;
        else if (remaining > 0.54) input.flip = true;
      }
    }
  }
}
