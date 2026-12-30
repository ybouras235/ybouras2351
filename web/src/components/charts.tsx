"use client";

import { useEffect, useState } from "react";

/** Counts up to `to` with a quint-out ease (instant with reduced motion). */
export function useCountUp(to: number, ms = 1400) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const instant = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const from = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = instant ? 1 : Math.min(1, (now - t0) / ms);
      setV(from + (to - from) * (1 - Math.pow(1 - k, 5)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [to, ms]);
  return v;
}

const RING = { c: 180, r: 150, ticks: 60, tickIn: 166, tickOut: 170, tickMajor: 174 };
const TICKS = Array.from({ length: RING.ticks }, (_, i) => {
  const a = (i / RING.ticks) * Math.PI * 2 - Math.PI / 2;
  const r2 = i % 5 ? RING.tickOut : RING.tickMajor;
  return {
    x1: RING.c + Math.cos(a) * RING.tickIn,
    y1: RING.c + Math.sin(a) * RING.tickIn,
    x2: RING.c + Math.cos(a) * r2,
    y2: RING.c + Math.sin(a) * r2,
    major: i % 5 === 0,
  };
});

function arcPath(p: number) {
  if (p <= 0.0005) return "M180 30";
  const a = Math.min(p, 0.9999) * Math.PI * 2;
  const x = RING.c + Math.sin(a) * RING.r;
  const y = RING.c - Math.cos(a) * RING.r;
  return `M180 30 A150 150 0 ${a > Math.PI ? 1 : 0} 1 ${x.toFixed(2)} ${y.toFixed(2)}`;
}

/**
 * Goal-completion ring (Orvi Ring, on light glass): 60 ticks, a violet gradient arc from 12 o'clock with a blurred
 * twin, a glowing head, and a big Geist number that counts up.
 */
export function Gauge({ value, label, caption }: { value: number; label: string; caption?: React.ReactNode }) {
  const v = useCountUp(value);
  const p = v / 100;
  const a = p * Math.PI * 2;
  const hx = RING.c + Math.sin(a) * RING.r;
  const hy = RING.c - Math.cos(a) * RING.r;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[260px]">
      <svg viewBox="0 0 360 360" className="absolute inset-0 h-full w-full overflow-visible">
        <defs>
          <linearGradient id="ph-arc" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0" stopColor="#5B3FE0" />
            <stop offset=".55" stopColor="#8A5BFF" />
            <stop offset="1" stopColor="#C2ADFF" />
          </linearGradient>
          <filter id="ph-blur" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="8" />
          </filter>
          <filter id="ph-halo" x="-200%" y="-200%" width="500%" height="500%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
        </defs>
        <circle cx={RING.c} cy={RING.c} r={RING.r} fill="none" stroke="rgba(91,63,224,.09)" strokeWidth="2" />
        {TICKS.map((k, i) => (
          <line
            key={i}
            x1={k.x1}
            y1={k.y1}
            x2={k.x2}
            y2={k.y2}
            stroke={`rgba(91,63,224,${k.major ? 0.28 : 0.12})`}
            strokeWidth="1.4"
            strokeLinecap="round"
          />
        ))}
        <path d={arcPath(p)} fill="none" stroke="url(#ph-arc)" strokeWidth="12" strokeLinecap="round" filter="url(#ph-blur)" opacity=".45" />
        <path d={arcPath(p)} fill="none" stroke="url(#ph-arc)" strokeWidth="5" strokeLinecap="round" />
        <circle cx={hx} cy={hy} r="13" fill="#A68CFF" filter="url(#ph-halo)" opacity=".75" />
        <circle cx={hx} cy={hy} r="6.5" fill="#fff" stroke="#8A5BFF" strokeWidth="2" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <p className="text-xs text-slate-500">{label}</p>
        <p className="text-[56px] font-normal leading-[1.05] tracking-[-2px] text-slate-900 [text-shadow:0_0_24px_rgba(138,91,255,.25)]">
          {Math.round(v)}
          <span className="text-[40px]">%</span>
        </p>
        {caption && <div className="mt-1 text-xs text-slate-500">{caption}</div>}
      </div>
    </div>
  );
}

/** Small circular progress ring used in tables. */
export function Ring({ value, size = 30, color }: { value: number; size?: number; color?: string }) {
  const r = (size - 5) / 2;
  const c = 2 * Math.PI * r;
  const col = color ?? (value >= 100 ? "#2fd3a0" : value >= 50 ? "#8A5BFF" : "#ff8a3d");
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(91,63,224,.1)" strokeWidth="3" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={col} strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} />
      <text x="50%" y="50%" dy="0.35em" textAnchor="middle" className="rotate-90 fill-slate-700 font-mono text-[8px] font-semibold" style={{ transformOrigin: "center" }}>
        {value}
      </text>
    </svg>
  );
}

/** Rounded vertical bars, optionally paired (e.g. created vs completed). */
export function Bars({
  data, colors = ["#ffb27a", "#8A5BFF"], height = 140,
}: { data: { label: string; values: number[] }[]; colors?: string[]; height?: number }) {
  const max = Math.max(1, ...data.flatMap((d) => d.values));
  return (
    <div className="flex items-stretch justify-between gap-2" style={{ height }}>
      {data.map((d) => (
        <div key={d.label} className="flex flex-1 flex-col items-center gap-1.5">
          <div className="flex w-full flex-1 items-end justify-center gap-1">
            {d.values.map((v, i) => (
              <div key={i} className="well relative flex h-full w-3 items-end rounded-full sm:w-4" title={`${v}`}>
                <div className="w-full rounded-full transition-all duration-500" style={{ height: `${(v / max) * 100}%`, background: colors[i], minHeight: v ? 6 : 0 }} />
              </div>
            ))}
          </div>
          <span className="font-mono text-[10px] text-slate-400">{d.label}</span>
        </div>
      ))}
    </div>
  );
}
