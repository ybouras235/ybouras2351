/** Device-agnostic input. Keyboard and touch both write here; the controller only reads here. */
export interface InputState {
  steer: number;
  throttle: number;
  brake: number;
  slide: boolean;
  /** Edge-triggered: set by devices, cleared by the controller once consumed. */
  jump: boolean;
  spin: boolean;
  flip: boolean;
}
export const emptyInput = (): InputState => ({
  steer: 0, throttle: 0, brake: 0, slide: false, jump: false, spin: false, flip: false,
});
