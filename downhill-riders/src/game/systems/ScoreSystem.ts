import { GameConfig } from '../GameConfig';
import type { Emit } from '../events';

const C = GameConfig.score;

export interface ScoreItem { key: string; label: string; points: number }

/**
 * Points, combo chain and multiplier. A chain grows by one per *different*
 * scoring move landed inside the window; the multiplier is the chain length.
 */
export class ScoreSystem {
  score = 0;
  chain = 0;
  timer = 0;
  bestCombo = 1;
  tricksLanded = 0;
  counts: Record<string, number> = {};
  private lastKey = '';
  private repeats = 0;
  private claimed = new Set<string>();

  constructor(private emit: Emit) {}

  get multiplier() { return Math.max(1, Math.min(C.maxMultiplier, this.chain)); }

  /** The window is frozen while airborne or sliding, so a long move can't time out its own combo. */
  update(dt: number, hold: boolean) {
    if (this.chain === 0 || hold) return;
    this.timer -= dt;
    if (this.timer <= 0) this.reset();
  }

  /** Award one or more moves landed together. Empty lists are ignored. */
  award(items: ScoreItem[], extra = 0) {
    if (!items.length) return 0;
    let base = extra;
    for (const it of items) {
      if (it.key === this.lastKey) this.repeats++;
      else { this.repeats = 0; this.chain++; }
      this.lastKey = it.key;
      base += it.points * C.repeatFactor ** this.repeats;
      this.counts[it.label] = (this.counts[it.label] ?? 0) + 1;
    }
    this.timer = C.comboWindow;
    const points = Math.round((base * this.multiplier) / 10) * 10;
    this.score += points;
    this.bestCombo = Math.max(this.bestCombo, this.multiplier);
    this.emit({
      type: 'score', label: items.map((i) => i.label).join(' + '), points, multiplier: this.multiplier,
      big: items.length > 1 || base >= 300,
    });
    return points;
  }

  /** Award something that may only ever pay once per run (an obstacle, a car, the finish). */
  awardOnce(id: string, item: ScoreItem) {
    if (this.claimed.has(id)) return 0;
    this.claimed.add(id);
    return this.award([item]);
  }

  /** Flat points outside the combo (finish bonuses). */
  bonus(points: number) { this.score += Math.round(points); }

  break() {
    if (this.chain > 1) this.emit({ type: 'comboLost' });
    this.reset();
  }

  private reset() { this.chain = 0; this.timer = 0; this.lastKey = ''; this.repeats = 0; }
}
