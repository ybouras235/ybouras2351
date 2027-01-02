import { GameConfig } from '../GameConfig';
import { clamp } from '../math';
import { COURSE_LENGTH } from '../environment/layout';

/** Race clock and distance. The clock only runs between the start signal and the line. */
export class ProgressSystem {
  time = 0;
  distance = 0;
  topSpeed = 0;
  finished = false;

  get progress() { return clamp(this.distance / (COURSE_LENGTH - GameConfig.player.startS), 0, 1); }

  /** Returns true on the single step that crosses the line. */
  update(dt: number, s: number, speed: number): boolean {
    if (this.finished) return false;
    this.time += dt;
    this.topSpeed = Math.max(this.topSpeed, speed);
    this.distance = Math.max(this.distance, Math.min(s, COURSE_LENGTH) - GameConfig.player.startS);
    if (s < COURSE_LENGTH) return false;
    this.finished = true;
    return true;
  }
}
