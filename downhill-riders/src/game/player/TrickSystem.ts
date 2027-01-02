import { GameConfig, type TrickId } from '../GameConfig';
import type { Emit } from '../events';
import type { ScoreItem, ScoreSystem } from '../systems/ScoreSystem';

const T = GameConfig.tricks;
const S = GameConfig.score;

export type TrickPhase = 'grounded' | 'air' | 'trick';

/**
 * grounded --takeOff--> air --start--> trick --(time up)--> air --land--> grounded
 * Nothing scores until land(); landing mid-trick or bailing discards the whole jump.
 */
export class TrickSystem {
  phase: TrickPhase = 'grounded';
  current: TrickId | null = null;
  /** 0..1 through the current trick. */
  progress = 0;
  airTime = 0;
  private queued: TrickId | null = null;
  private done: TrickId[] = [];
  private cleared = new Map<string, ScoreItem>();

  constructor(private score: ScoreSystem, private emit: Emit) {}

  takeOff() {
    this.phase = 'air';
    this.airTime = 0;
    this.clear();
  }

  request(id: TrickId) {
    if (this.phase === 'grounded' || id === 'ollie') return false;
    if (this.phase === 'trick') {
      if (this.progress < 0.5) return false;
      this.queued = id;
      return true;
    }
    this.phase = 'trick';
    this.current = id;
    this.progress = 0;
    this.emit({ type: 'trickStart', label: T[id].label });
    return true;
  }

  /** Register an obstacle flown over during this jump; paid only if the jump is landed. */
  flewOver(id: string, item: ScoreItem) { if (this.phase !== 'grounded') this.cleared.set(id, item); }

  update(dt: number) {
    if (this.phase === 'grounded') return;
    this.airTime += dt;
    if (this.phase !== 'trick' || !this.current) return;
    this.progress += dt / T[this.current].time;
    if (this.progress >= 1) {
      this.done.push(this.current);
      this.current = null;
      this.progress = 0;
      this.phase = 'air';
      if (this.queued) { const q = this.queued; this.queued = null; this.request(q); }
    }
  }

  /** Touch down. Returns false when the rider lands mid-trick, in which case nothing is paid. */
  land(): boolean {
    if (this.phase === 'grounded') return true;
    if (this.current) {
      if (this.progress < GameConfig.trickCommit) { this.cancel(); return false; }
      this.done.push(this.current);
    }
    const items: ScoreItem[] = this.done.map((id) => ({ key: id, label: T[id].label, points: T[id].points }));
    let extra = items.length ? S.landing : 0;
    for (const [, it] of this.cleared) items.push(it);
    if (!items.length && this.airTime >= S.minOllieAir) items.push({ key: 'ollie', label: T.ollie.label, points: T.ollie.points });
    if (this.airTime >= S.bigAirTime) { extra += S.bigAir; if (items.length) items[0].label = `Big ${items[0].label}`; }
    this.score.tricksLanded += this.done.length || (items.length ? 1 : 0);
    this.phase = 'grounded';
    this.clear();
    this.score.award(items, extra);
    return true;
  }

  cancel() { this.phase = 'grounded'; this.clear(); }

  private clear() { this.current = null; this.progress = 0; this.queued = null; this.done = []; this.cleared.clear(); }
}
