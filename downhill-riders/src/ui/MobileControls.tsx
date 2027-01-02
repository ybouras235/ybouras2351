import { useRef, type PointerEvent, type ReactNode } from 'react';
import { press, sync, touch } from '../hooks/useGameControls';
import { audio } from '../audio/AudioManager';
import { clamp } from '../game/math';

const RADIUS = 52;

/** Each control captures its own pointer, so any number of thumbs work at once. */
function Pad({ className, label, down, up, children }: { className: string; label: string; down: () => void; up?: () => void; children: ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null);
  const end = () => { ref.current?.classList.remove('on'); up?.(); };
  return (
    <button
      ref={ref} type="button" className={`pad ${className}`} aria-label={label}
      onPointerDown={(e) => { e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.classList.add('on'); audio.unlock(); navigator.vibrate?.(8); down(); }}
      onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}
    >{children}<small>{label}</small></button>
  );
}

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>;

export function MobileControls() {
  const base = useRef<HTMLDivElement>(null), knob = useRef<HTMLDivElement>(null);
  const origin = useRef<{ id: number; x: number; y: number } | null>(null);

  const start = (e: PointerEvent<HTMLDivElement>) => {
    if (origin.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    audio.unlock();
    // The stick appears wherever the thumb lands.
    origin.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    const box = e.currentTarget.getBoundingClientRect();
    Object.assign(base.current!.style, { left: `${e.clientX - box.left}px`, top: `${e.clientY - box.top}px`, bottom: 'auto' });
    base.current!.classList.add('on');
  };
  const move = (e: PointerEvent) => {
    const o = origin.current;
    if (!o || o.id !== e.pointerId) return;
    let x = (e.clientX - o.x) / RADIUS, y = (e.clientY - o.y) / RADIUS;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    knob.current!.style.transform = `translate(${x * RADIUS}px, ${y * RADIUS}px)`;
    const dead = 0.1, mag = clamp((Math.abs(x) - dead) / (0.85 - dead), 0, 1);
    touch.x = Math.sign(x) * mag ** 1.25;
    touch.y = -y;
    sync();
  };
  const end = (e: PointerEvent) => {
    if (origin.current?.id !== e.pointerId) return;
    origin.current = null;
    touch.x = touch.y = 0;
    sync();
    knob.current!.style.transform = '';
    base.current!.classList.remove('on');
    base.current!.removeAttribute('style');
  };

  return (
    <div className="touch">
      <div className="stick-zone" onPointerDown={start} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
        <div className="stick" ref={base}><div className="knob" ref={knob} /></div>
      </div>
      <div className="pads">
        <Pad className="p-brake" label="Brake" down={() => { touch.brake = true; sync(); }} up={() => { touch.brake = false; sync(); }}><Icon d="M6 6h12v12H6z" /></Pad>
        <Pad className="p-spin" label="Spin" down={() => press('spin')}><Icon d="M19 12a7 7 0 1 1-2.3-5.2M19 3v5h-5" /></Pad>
        <Pad className="p-flip" label="Flip" down={() => press('flip')}><Icon d="M4 9h13l-4-4M20 15H7l4 4" /></Pad>
        <Pad className="p-slide" label="Slide" down={() => { touch.slide = true; sync(); }} up={() => { touch.slide = false; sync(); }}><Icon d="M3 18c6 0 9-2 11-6s4-6 7-6M15 20h6" /></Pad>
        <Pad className="p-jump" label="Jump" down={() => press('jump')}><Icon d="M12 20V5M5 11l7-7 7 7" /></Pad>
      </div>
    </div>
  );
}
