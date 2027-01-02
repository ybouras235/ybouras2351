import { useEffect, useMemo, useRef, useState } from 'react';
import { audio } from '../audio/AudioManager';
import { GameConfig } from '../game/GameConfig';
import { world } from '../game/GameLoop';
import { COURSE_LENGTH } from '../game/environment/layout';
import { track } from '../game/environment/Track';
import { useGame } from '../store/gameStore';
import { fmt, fmtTime } from './common';

interface Toast { id: number; title: string; sub: string; tone: 'score' | 'big' | 'bad' }

/** The course drawn from above, as an SVG path plus a lookup for the rider's dot. */
function useMinimap() {
  return useMemo(() => {
    const pts: [number, number][] = [];
    for (let s = 0; s <= track.finish; s += 20) { const f = track.frame(s); pts.push([f.x, f.z]); }
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    const x0 = Math.min(...xs), z0 = Math.min(...zs), k = 100 / (Math.max(...zs) - z0);
    const to = ([x, z]: [number, number]) => [(x - x0) * k * 1.8 + 5, (z - z0) * k + 5] as const;
    return { w: (Math.max(...xs) - x0) * k * 1.8 + 10, d: pts.map((p, i) => `${i ? 'L' : 'M'}${to(p).map((n) => n.toFixed(1)).join(' ')}`).join(''), to };
  }, []);
}

export function GameHUD({ touch }: { touch: boolean }) {
  const pause = useGame((s) => s.pause), map = useMinimap();
  const speed = useRef<HTMLElement>(null), score = useRef<HTMLElement>(null), time = useRef<HTMLElement>(null), dist = useRef<HTMLElement>(null);
  const mult = useRef<HTMLElement>(null), window_ = useRef<HTMLElement>(null), bar = useRef<HTMLElement>(null), dot = useRef<SVGCircleElement>(null);
  const lives = useRef<HTMLDivElement>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let id = 0;
    const timers = new Set<number>();
    const later = (fn: () => void, ms: number) => { const t = window.setTimeout(() => { timers.delete(t); fn(); }, ms); timers.add(t); };
    const toast = (title: string, sub: string, tone: Toast['tone']) => {
      const t = { id: ++id, title, sub, tone };
      setToasts([t]);
      later(() => setToasts((l) => l.filter((x) => x.id !== t.id)), 1500);
    };
    const off = world.on((e) => {
      if (e.type === 'score') toast(e.label, `+${fmt(e.points)}${e.multiplier > 1 ? `  ×${e.multiplier}` : ''}`, e.big ? 'big' : 'score');
      else if (e.type === 'comboLost') toast('Combo lost', '', 'bad');
      else if (e.type === 'bail') toast(e.reason, e.left === 1 ? 'Last chance' : e.left ? `${e.left} bails left` : 'Run over', 'bad');
      else if (e.type === 'count') { setCount(e.n); if (e.n === 0) later(() => setCount(null), 800); }
    });
    return () => { off(); timers.forEach(clearTimeout); };
  }, []);

  // Fast-changing numbers bypass React: one rAF writing text nodes.
  useEffect(() => {
    let raf = 0;
    const put = (el: HTMLElement | null, text: string) => { if (el && el.textContent !== text) el.textContent = text; };
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const p = world.player, sc = world.score;
      put(speed.current, String(Math.round(p.speed * 3.6)));
      put(score.current, fmt(sc.score));
      put(time.current, fmtTime(world.progress.time));
      put(dist.current, `${fmt(world.progress.distance)} m`);
      put(mult.current, sc.multiplier > 1 ? `×${sc.multiplier}` : '');
      if (window_.current) window_.current.style.transform = `scaleX(${sc.chain ? Math.max(0, sc.timer / GameConfig.score.comboWindow) : 0})`;
      if (bar.current) bar.current.style.transform = `scaleX(${world.progress.progress})`;
      if (lives.current) [...lives.current.children].forEach((c, i) => c.classList.toggle('gone', i < p.bails));
      const f = track.frame(Math.min(p.s, track.finish)), [x, y] = map.to([f.x, f.z]);
      dot.current?.setAttribute('cx', x.toFixed(1)); dot.current?.setAttribute('cy', y.toFixed(1));
    };
    tick();
    return () => cancelAnimationFrame(raf);
  }, [map]);

  return (
    <div className="hud">
      <div className="hud-tl chip">
        <b ref={time} className="time">0:00.0</b>
        <span ref={dist} className="dist" />
        <div className="lives" ref={lives} aria-label="Bails left">{Array.from({ length: GameConfig.collision.maxBails }, (_, i) => <i key={i} />)}</div>
      </div>
      <div className="hud-progress" aria-label={`Course ${COURSE_LENGTH} m`}><i ref={bar} /></div>
      <div className="hud-tr">
        <svg className="minimap" viewBox={`0 0 ${map.w.toFixed(0)} 110`} aria-hidden="true">
          <path d={map.d} className="m-out" /><path d={map.d} className="m-in" /><circle ref={dot} r="4.5" />
        </svg>
        <button type="button" className="pause" aria-label="Pause" onClick={() => { audio.ui(); pause(); }}><svg viewBox="0 0 24 24" width="22"><path d="M7 4v16M17 4v16" stroke="currentColor" strokeWidth="5" /></svg></button>
      </div>
      <div className="hud-speed chip"><b ref={speed}>0</b><span>km/h</span></div>
      <div className="hud-score chip">
        <em ref={mult} /><b ref={score}>0</b><i className="window"><i ref={window_} /></i>
      </div>
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => <div key={t.id} className={`toast ${t.tone}`}><strong>{t.title}</strong>{t.sub && <span>{t.sub}</span>}</div>)}
      </div>
      {count !== null && <div key={count} className="count">{count || 'Go!'}</div>}
      {count !== null && count > 0 && <p className="hint">{touch ? 'Left thumb steers, push up to tuck. Hold Slide through tight bends.' : 'Arrows steer, ↑ tucks for speed. Hold Shift to slide through tight bends.'}</p>}
    </div>
  );
}
