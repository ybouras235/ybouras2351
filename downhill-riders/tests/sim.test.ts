import { describe, expect, it } from 'vitest';
import { GameConfig } from '../src/game/GameConfig';
import { GameWorld } from '../src/game/GameLoop';
import type { GameEvent } from '../src/game/events';
import { track, hasRail } from '../src/game/environment/Track';
import { OBSTACLES, RAMPS } from '../src/game/environment/layout';
import { ScoreSystem } from '../src/game/systems/ScoreSystem';
import { TrickSystem } from '../src/game/player/TrickSystem';

const DT = 1 / 90;
function racing(clear = true) {
  const w = new GameWorld();
  const events: GameEvent[] = [];
  w.on((e) => events.push(e));
  w.reset('racing');
  if (clear) { w.collision.obstacles = []; w.collision.cars = []; }
  const run = (sec: number, each?: () => void) => { for (let t = 0; t < sec; t += DT) { each?.(); w.step(DT); } };
  return { w, p: w.player, events, run };
}

describe('track', () => {
  it('is continuous in position, heading and grade', () => {
    let a = track.frame(track.start);
    for (let s = track.start + 1; s < track.end; s++) {
      const b = track.frame(s);
      expect(Math.hypot(b.x - a.x, b.z - a.z)).toBeCloseTo(1, 2);
      expect(Math.abs(b.heading - a.heading)).toBeLessThan(0.03);
      expect(Math.abs(b.slope - a.slope)).toBeLessThan(0.002);
      expect(Math.abs(b.kappa - a.kappa)).toBeLessThan(0.002);
      expect(b.y).toBeLessThan(a.y);
      expect(b.z).toBeLessThan(a.z);
      a = b;
    }
    expect(a.y).toBeGreaterThan(2);
  });
  it('never comes near itself', () => {
    for (let i = 0; i < track.finish; i += 10) for (let j = i + 150; j < track.finish; j += 10) {
      const a = track.frame(i), b = track.frame(j);
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(50);
    }
  });
  it('finds the nearest centreline point', () => {
    for (let s = 0; s < track.finish; s += 37) for (const d of [-25, -6, 6, 25]) {
      const q = track.point(s, d);
      const n = track.nearest(q.x, q.z);
      expect(n.dist).toBeCloseTo(Math.abs(d), 0);
      expect(n.side).toBe(Math.sign(d));
    }
  });
  it('has dry and wet sections', () => {
    let wet = 0, n = 0;
    for (let s = 10; s < track.finish; s += 2) for (let d = -5; d <= 5; d++) { wet += track.wetness(s, d) > 0.5 ? 1 : 0; n++; }
    expect(wet / n).toBeGreaterThan(0.12);
    expect(wet / n).toBeLessThan(0.55);
  });
});

describe('movement', () => {
  it('accelerates downhill without input and faster when tucking', () => {
    const a = racing(), b = racing();
    a.run(8); b.run(8, () => { b.w.input.throttle = 1; });
    expect(a.p.speed).toBeGreaterThan(14);
    expect(b.p.speed).toBeGreaterThan(a.p.speed + 2);
  });
  it('steers both ways and recentres', () => {
    for (const dir of [-1, 1]) {
      const { w, p, run } = racing();
      p.d = 0; p.speed = 15;
      run(0.6, () => { w.input.steer = dir; });
      expect(Math.sign(p.d)).toBe(dir);
      const yaw = Math.abs(p.yaw);
      run(1.5, () => { w.input.steer = 0; });
      expect(Math.abs(p.yaw)).toBeLessThan(yaw * 0.4);
    }
  });
  it('brakes to a stop', () => {
    const { w, p, run } = racing();
    p.speed = 20;
    run(3, () => { w.input.brake = 1; });
    expect(p.speed).toBe(0);
  });
  it('jumps once per landing', () => {
    const { w, p, events, run } = racing();
    p.speed = 15;
    w.input.jump = true; run(0.3);
    expect(p.grounded).toBe(false);
    const vy = p.vy;
    w.input.jump = true; w.step(DT);
    expect(p.vy).toBeLessThan(vy);
    run(1.2);
    expect(p.grounded).toBe(true);
    expect(events.filter((e) => e.type === 'jump')).toHaveLength(1);
    expect(events.filter((e) => e.type === 'land')).toHaveLength(1);
  });
  it('slides: angled board, less speed, tighter turn, paid once', () => {
    const { w, p, events, run } = racing();
    p.speed = 22;
    run(1, () => { w.input.slide = true; w.input.steer = 1; });
    expect(Math.abs(p.slideAngle)).toBeGreaterThan(0.9);
    expect(p.speed).toBeLessThan(20);
    run(0.3, () => { w.input.slide = false; w.input.steer = 0; });
    const paid = events.filter((e) => e.type === 'score');
    expect(paid).toHaveLength(1);
    expect(w.score.score).toBe(150);
  });
  it('kicks off ramps', () => {
    const { w, p, events, run } = racing();
    p.s = RAMPS[0].s - 8; p.d = RAMPS[0].d; p.speed = 22;
    run(0.9);
    expect(events.some((e) => e.type === 'jump' && e.ramp)).toBe(true);
    expect(p.h).toBeGreaterThan(1);
    expect(w.tricks.phase).toBe('air');
  });
  it('is contained by guardrails and the verge', () => {
    const { w, p, run } = racing();
    p.speed = 15;
    run(25, () => { w.input.steer = 1; expect(Math.abs(p.d)).toBeLessThanOrEqual(GameConfig.road.limit + 0.01); });
    let s = 0; while (!hasRail(s, 1) && !hasRail(s, -1)) s++;
    expect(s).toBeLessThan(400);
  });
});

describe('collisions', () => {
  it('cones slow, break the combo and fall', () => {
    const { w, p, events, run } = racing(false);
    const cone = OBSTACLES.find((o) => o.kind === 'cone')!;
    p.s = cone.s - 5; p.d = cone.d; p.speed = 20; w.score.chain = 3;
    run(0.4);
    expect(events.some((e) => e.type === 'hit')).toBe(true);
    expect(p.bailed).toBe(false);
    expect(p.speed).toBeLessThan(18);
    expect(w.score.chain).toBe(0);
  });
  it('rocks cause a bail, then a recovery', () => {
    const { p, events, run } = racing(false);
    const rock = OBSTACLES.find((o) => o.kind === 'rock')!;
    p.s = rock.s - 5; p.d = rock.d; p.speed = 20;
    run(0.5);
    expect(p.bailed).toBe(true);
    run(2.5);
    expect(p.bailed).toBe(false);
    expect(events.some((e) => e.type === 'respawn')).toBe(true);
    expect(p.s).toBeGreaterThan(rock.s);
  });
  it('a row of cones cleared pays one bonus, on landing', () => {
    const { w, p, events, run } = racing(false);
    p.s = 190 - 8; p.d = 2.7; p.speed = 20; w.input.jump = true;
    run(0.5);
    expect(w.score.score).toBe(0);
    run(1);
    const paid = events.filter((e) => e.type === 'score');
    expect(paid).toHaveLength(1);
    expect(paid[0]).toMatchObject({ label: 'Over the cones' });
  });
  it('traffic knocks cones over', () => {
    const { w, p, run } = racing(false);
    p.s = 251; p.d = 4; p.speed = 5;
    run(6, () => { p.speed = 5; });
    expect(w.collision.obstacles.filter((o) => o.s === 385 && o.hitAge >= 0).length).toBeGreaterThan(0);
  });
  it('ends the run after the last bail and can restart', () => {
    const { w, p } = racing();
    for (let i = 0; i < GameConfig.collision.maxBails; i++) { p.invuln = 0; p.bail('test'); for (let t = 0; t < 2.2; t += DT) w.step(DT); }
    expect(w.result?.outcome).toBe('failed');
    w.input.slide = true; w.input.steer = 1;
    w.reset('countdown');
    expect(w.input).toMatchObject({ slide: false, steer: 0 });
    expect(w.result).toBeNull();
    expect(w.player.bails).toBe(0);
  });
});

describe('tricks and scoring', () => {
  const rig = () => {
    const events: GameEvent[] = [];
    const score = new ScoreSystem((e) => events.push(e));
    return { events, score, tricks: new TrickSystem(score, (e) => events.push(e)) };
  };
  const air = (t: TrickSystem, sec: number) => { for (let i = 0; i < sec * 90; i++) t.update(DT); };

  it('pays nothing until landing and only once', () => {
    const { score, tricks } = rig();
    tricks.takeOff(); tricks.request('kickflip'); air(tricks, 0.8);
    expect(score.score).toBe(0);
    expect(tricks.land()).toBe(true);
    expect(score.score).toBe(300);
    tricks.land(); tricks.land();
    expect(score.score).toBe(300);
  });
  it('pays nothing when landing mid-trick', () => {
    const { score, tricks } = rig();
    tricks.takeOff(); tricks.request('spin360'); air(tricks, 0.3);
    expect(tricks.land()).toBe(false);
    expect(score.score).toBe(0);
  });
  it('cannot trick on the ground', () => expect(rig().tricks.request('kickflip')).toBe(false));
  it('grows the multiplier with variety, not repetition', () => {
    const { score } = rig();
    const k = { key: 'kickflip', label: 'Kickflip', points: 200 }, s = { key: 'slide', label: 'Slide', points: 100 };
    expect(score.award([k])).toBe(200);
    expect(score.award([s])).toBe(200);
    expect(score.multiplier).toBe(2);
    expect(score.award([s])).toBe(100);
    expect(score.multiplier).toBe(2);
  });
  it('expires combos, but not mid-air', () => {
    const { score } = rig();
    score.award([{ key: 'a', label: 'A', points: 100 }]);
    score.update(10, true);
    expect(score.chain).toBe(1);
    score.update(10, false);
    expect(score.chain).toBe(0);
  });
  it('performs every trick through the real controls', () => {
    const cases = [['kickflip', { flip: true }], ['heelflip', { flip: true, steer: -1 }], ['spin360', { spin: true }], ['backflip', { spin: true, brake: 1 }]] as const;
    for (const [id, inp] of cases) {
      const { w, p, events } = racing();
      p.speed = 20; w.input.jump = true; w.step(DT);
      Object.assign(w.input, inp); w.step(DT);
      expect(w.tricks.current).toBe(id);
      Object.assign(w.input, { steer: 0, brake: 0 });
      for (let t = 0; t < 1.3; t += DT) w.step(DT);
      // A flat-ground ollie has room for flips and a 360; a backflip needs a ramp.
      expect(events.some((e) => e.type === 'score')).toBe(id !== 'backflip');
      expect(events.some((e) => e.type === 'bail')).toBe(id === 'backflip');
    }
  });
});

describe('full race', () => {
  it('can be finished by the autopilot with a sane time and score', () => {
    const w = new GameWorld();
    const log: string[] = [];
    w.on((e) => { if (e.type === 'bail' || e.type === 'score') log.push(`${Math.round(w.player.s)} ${e.type} ${'label' in e ? `${e.label} ${e.points}x${e.multiplier}` : 'reason' in e ? e.reason : ''}`); });
    w.reset('countdown'); w.autopilotRace = true;
    for (let t = 0; t < 260 && !w.result; t += DT) w.step(DT);
    if (process.env.LOG) console.log(log.join('\n'), w.result);
    expect(w.result?.outcome).toBe('finished');
    expect(w.result!.time).toBeGreaterThan(85);
    expect(w.result!.time).toBeLessThan(170);
    expect(w.result!.score).toBeGreaterThan(3000);
  });
  it('does not step while nobody calls it (pause) and emits 3-2-1-GO', () => {
    const w = new GameWorld();
    const n: number[] = [];
    w.on((e) => { if (e.type === 'count') n.push(e.n); });
    w.reset('countdown');
    for (let t = 0; t < 4; t += DT) w.step(DT);
    expect(n).toEqual([3, 2, 1, 0]);
    expect(w.mode).toBe('racing');
  });
});
