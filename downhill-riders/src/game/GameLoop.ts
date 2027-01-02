import { GameConfig } from './GameConfig';
import type { Emit, GameEvent } from './events';
import { Autopilot } from './player/Autopilot';
import { emptyInput, type InputState } from './player/input';
import { PlayerController } from './player/PlayerController';
import { TrickSystem } from './player/TrickSystem';
import { CollisionSystem } from './systems/CollisionSystem';
import { ProgressSystem } from './systems/ProgressSystem';
import { ScoreSystem } from './systems/ScoreSystem';
import { COURSE_LENGTH } from './environment/layout';

/** attract = autopilot demo behind the menu; idle = coasting after the race. */
export type Mode = 'attract' | 'countdown' | 'racing' | 'idle';

export interface RunResult {
  outcome: 'finished' | 'failed';
  score: number; time: number; distance: number; tricks: number; bestCombo: number; bails: number; topSpeed: number;
}

/** One run of the game. Owns all simulation state; rendering only ever reads from it. */
export class GameWorld {
  mode: Mode = 'attract';
  countdown = 0;
  score!: ScoreSystem;
  tricks!: TrickSystem;
  player!: PlayerController;
  collision!: CollisionSystem;
  progress!: ProgressSystem;
  input: InputState = emptyInput();
  result: RunResult | null = null;
  /** Simulation clock; drives ambient animation so that pausing freezes everything. */
  clock = 0;
  sensitivity = 1;
  /** Test hook: let the autopilot ride a real race. */
  autopilotRace = false;
  private pilot = new Autopilot();
  private listeners = new Set<Emit>();

  constructor() { this.reset('attract'); }

  on(fn: Emit) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  private emit = (e: GameEvent) => { for (const l of this.listeners) l(e); };

  reset(mode: Mode) {
    this.mode = mode;
    this.result = null;
    Object.assign(this.input, emptyInput());
    this.score = new ScoreSystem(this.emit);
    this.tricks = new TrickSystem(this.score, this.emit);
    this.player = new PlayerController(this.tricks, this.score, this.emit);
    this.collision = new CollisionSystem(this.player, this.tricks, this.score);
    this.progress = new ProgressSystem();
    this.countdown = mode === 'countdown' ? GameConfig.race.countdown : 0;
    if (mode === 'attract') { this.player.s = 40; this.player.speed = 16; }
  }

  /** Advance by a rendered frame, in sub-steps small enough for the collision boxes. */
  advance(frameDt: number) {
    const dt = Math.min(frameDt, GameConfig.sim.maxFrame);
    const n = Math.max(1, Math.ceil(dt / GameConfig.sim.maxStep));
    for (let i = 0; i < n; i++) this.step(dt / n);
  }

  step(dt: number) {
    this.clock += dt;
    const p = this.player;
    p.sensitivity = this.sensitivity;

    if (this.mode === 'countdown') {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      const now = Math.ceil(this.countdown);
      if (now !== before && now <= 3) this.emit({ type: 'count', n: Math.max(0, now) });
      if (this.countdown > 0) return;
      this.mode = 'racing';
      p.speed = 5;
    }

    if (this.mode === 'attract' || (this.mode === 'racing' && this.autopilotRace)) this.pilot.drive(this, this.input);
    if (this.mode === 'idle') Object.assign(this.input, emptyInput(), { brake: this.result?.outcome === 'finished' ? 0.55 : 0 });

    p.update(dt, this.input);
    this.collision.update(dt);
    this.score.update(dt, !p.grounded || p.sliding);

    if (this.mode === 'racing') {
      if (this.progress.update(dt, p.s, p.speed)) this.finish();
      else if (p.bailed && p.bailTimer <= 0) this.end('failed');
    } else if (this.mode === 'attract' && (p.s > COURSE_LENGTH || (p.bailed && p.bailTimer <= 0))) {
      this.reset('attract');
    }
  }

  private finish() {
    // A trick still in the air at the line counts if it is already past its commit point.
    if (!this.player.grounded) this.tricks.land();
    this.player.endSlide(true);
    const S = GameConfig.score;
    this.score.bonus(S.finish + Math.max(0, S.parTime - this.progress.time) * S.timeBonus);
    this.end('finished');
  }

  private end(outcome: RunResult['outcome']) {
    this.mode = 'idle';
    this.result = {
      outcome, score: this.score.score, time: this.progress.time, distance: this.progress.distance,
      tricks: this.score.tricksLanded, bestCombo: this.score.bestCombo, bails: this.player.bails, topSpeed: this.progress.topSpeed,
    };
    this.emit({ type: outcome === 'finished' ? 'finish' : 'failed' });
  }
}

export const world = new GameWorld();
