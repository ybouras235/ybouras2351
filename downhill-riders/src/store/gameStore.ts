import { create } from 'zustand';
import { world, type RunResult } from '../game/GameLoop';
import type { QualityId } from '../game/render/quality';

export type Phase = 'menu' | 'playing' | 'paused' | 'results';
export interface Settings {
  sound: number; music: number; quality: QualityId; camera: number; controls: number;
  /** True until the player picks a graphics preset; lets the game step down by itself. */
  auto: boolean;
}
export interface Best { score: number; time: number | null }

const KEY = 'downhill-riders/v1';
const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const defaults: Settings = { sound: 0.8, music: 0.5, quality: coarse ? 'medium' : 'high', camera: 1, controls: 1, auto: true };

function load(): { settings: Settings; best: Best } {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { settings: { ...defaults, ...raw.settings }, best: { score: 0, time: null, ...raw.best } };
  } catch {
    return { settings: defaults, best: { score: 0, time: null } };
  }
}
function save(settings: Settings, best: Best) {
  try { localStorage.setItem(KEY, JSON.stringify({ settings, best })); } catch { /* private mode: play on without saving */ }
}

interface Store {
  phase: Phase;
  settingsOpen: boolean;
  settings: Settings;
  best: Best;
  result: RunResult | null;
  newBest: boolean;
  /** Increments whenever the simulation is replaced, so the camera can cut instead of flying there. */
  runId: number;
  ready: boolean;
  start(): void;
  pause(): void;
  resume(): void;
  toMenu(): void;
  finish(r: RunResult): void;
  openSettings(open: boolean): void;
  set<K extends keyof Settings>(key: K, value: Settings[K]): void;
  stepDown(): void;
  setReady(): void;
}

const initial = load();
world.sensitivity = initial.settings.controls;

export const useGame = create<Store>((set, get) => ({
  phase: 'menu', settingsOpen: false, ...initial, result: null, newBest: false, runId: 0, ready: false,
  start: () => { world.reset('countdown'); set({ phase: 'playing', result: null, settingsOpen: false, runId: get().runId + 1 }); },
  pause: () => { if (get().phase === 'playing') set({ phase: 'paused' }); },
  resume: () => { if (get().phase === 'paused') set({ phase: 'playing', settingsOpen: false }); },
  toMenu: () => { world.reset('attract'); set({ phase: 'menu', result: null, settingsOpen: false, runId: get().runId + 1 }); },
  finish: (r) => {
    const { best, settings } = get();
    const next: Best = {
      score: Math.max(best.score, r.score),
      time: r.outcome === 'finished' ? Math.min(best.time ?? Infinity, r.time) : best.time,
    };
    save(settings, next);
    set({ phase: 'results', result: r, newBest: r.score > best.score, best: next });
  },
  openSettings: (settingsOpen) => set({ settingsOpen }),
  set: (key, value) => {
    const settings = { ...get().settings, [key]: value, ...(key === 'quality' && { auto: false }) };
    world.sensitivity = settings.controls;
    save(settings, get().best);
    set({ settings });
  },
  stepDown: () => {
    const { settings, best } = get();
    if (!settings.auto || settings.quality === 'low') return;
    const next = { ...settings, quality: settings.quality === 'high' ? 'medium' as const : 'low' as const };
    save(next, best);
    set({ settings: next });
  },
  setReady: () => set({ ready: true }),
}));
