import { useEffect } from 'react';
import { world } from '../game/GameLoop';
import { clamp } from '../game/math';
import { useGame } from '../store/gameStore';
import { audio } from '../audio/AudioManager';

/** Analogue/touch contribution, merged with the keyboard below. */
export const touch = { x: 0, y: 0, slide: false, brake: false };
const keys = new Set<string>();

/** Physical key positions, so the cluster is under the same fingers on QWERTY and AZERTY. */
const MAP: Record<string, string> = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  ShiftLeft: 'slide', ShiftRight: 'slide', Space: 'jump', KeyQ: 'spin', KeyE: 'flip',
};

/** Combine every device into the one input state the controller reads. */
export function sync() {
  const i = world.input, k = (n: string) => (keys.has(n) ? 1 : 0);
  i.steer = clamp(k('right') - k('left') + touch.x, -1, 1);
  i.throttle = clamp(k('up') + Math.max(0, touch.y - 0.25) * 1.5, 0, 1);
  i.brake = touch.brake || k('down') ? 1 : clamp((-touch.y - 0.45) * 2, 0, 1);
  i.slide = touch.slide || keys.has('slide');
}
export function press(action: 'jump' | 'spin' | 'flip') { world.input[action] = true; }
export function releaseAll() { keys.clear(); Object.assign(touch, { x: 0, y: 0, slide: false, brake: false }); sync(); }

export function useGameControls() {
  const phase = useGame((s) => s.phase);
  useEffect(() => { releaseAll(); }, [phase]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const g = useGame.getState();
      if (e.code === 'Escape' && !e.repeat) {
        audio.ui();
        if (g.settingsOpen) g.openSettings(false); else if (g.phase === 'playing') g.pause(); else if (g.phase === 'paused') g.resume();
        return;
      }
      const a = MAP[e.code];
      if (!a || g.phase !== 'playing') return;
      e.preventDefault();
      if (e.repeat) return;
      audio.unlock();
      if (a === 'jump' || a === 'spin' || a === 'flip') press(a); else { keys.add(a); sync(); }
    };
    const up = (e: KeyboardEvent) => { const a = MAP[e.code]; if (a) { keys.delete(a); if (useGame.getState().phase === 'playing') sync(); } };
    // Losing focus mid-run would otherwise leave keys stuck and the race running unseen.
    const away = () => { releaseAll(); if (document.hidden) { useGame.getState().pause(); audio.suspend(); } };
    const back = () => { if (document.hidden) away(); else audio.resume(); };
    const noMenu = (e: Event) => e.preventDefault();
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    window.addEventListener('blur', away); document.addEventListener('visibilitychange', back);
    window.addEventListener('contextmenu', noMenu);
    return () => {
      window.removeEventListener('keydown', down); window.removeEventListener('keyup', up);
      window.removeEventListener('blur', away); document.removeEventListener('visibilitychange', back);
      window.removeEventListener('contextmenu', noMenu);
    };
  }, []);
}
