export type GameEvent =
  | { type: 'jump'; ramp: boolean }
  | { type: 'land'; hard: boolean; airTime: number }
  | { type: 'trickStart'; label: string }
  | { type: 'slideStart' }
  | { type: 'slideEnd' }
  | { type: 'score'; label: string; points: number; multiplier: number; big: boolean }
  | { type: 'comboLost' }
  | { type: 'hit'; what: string }
  | { type: 'bail'; reason: string; left: number }
  | { type: 'respawn' }
  | { type: 'count'; n: number }
  | { type: 'finish' }
  | { type: 'failed' };
export type Emit = (e: GameEvent) => void;
