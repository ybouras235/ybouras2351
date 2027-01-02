import type { WebGLRenderer } from 'three';
import { world } from './GameLoop';
import { useGame } from '../store/gameStore';

interface DebugWindow { __DR?: { world: typeof world; store: typeof useGame; render?: { calls: number; triangles: number } } }
const w = window as unknown as DebugWindow;

/** Record the cost of a whole frame, mirror and shadow passes included. */
export function debugFrame(gl: WebGLRenderer) {
  if (!w.__DR) return;
  gl.info.autoReset = false;
  w.__DR.render = { calls: gl.info.render.calls, triangles: gl.info.render.triangles };
  gl.info.reset();
}

/** `?debug` exposes the simulation so that automated tests can drive it. Nothing is attached otherwise. */
export function installDebug() {
  if (!new URLSearchParams(location.search).has('debug')) return;
  w.__DR = { world, store: useGame };
}
