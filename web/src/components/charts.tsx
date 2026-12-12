"use client";

/** Semi-circle gauge, like the "Overall Progress" widget. */
export function Gauge({ value, label }: { value: number; label: string }) {
  const r = 80;
  const c = Math.PI * r;
  return (
    <div className="relative mx-auto w-full max-w-[240px]">
      <svg viewBox="0 0 200 110" className="w-full">
        <defs>
          <linearGradient id="gauge" x1="0" x2="1">
            <stop offset="0" stopColor="#10B981" />
            <stop offset="0.6" stopColor="#F59E0B" />
            <stop offset="1" stopColor="#F97362" />
          </linearGradient>
        </defs>
        <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="#EEF0F6" strokeWidth="14" strokeLinecap="round" />
        <path
          d="M20 100 A80 80 0 0 1 180 100"
          fill="none"
          stroke="url(#gauge)"
          strokeWidth="14"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - value / 100)}
          style={{ transition: "stroke-dashoffset .6s ease" }}
        />
      </svg>
      <div className="absolute inset-x-0 bottom-1 text-center">
        <p className="text-3xl font-semibold text-slate-800">{value}%</p>
        <p className="text-xs text-slate-400">{label}</p>
      </div>
    </div>
  );
}

/** Small circular progress ring used in tables. */
export function Ring({ value, size = 30, color }: { value: number; size?: number; color?: string }) {
  const r = (size - 5) / 2;
  const c = 2 * Math.PI * r;
  const col = color ?? (value >= 100 ? "#10B981" : value >= 50 ? "#F59E0B" : "#F97362");
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#EEF0F6" strokeWidth="3" />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={col} strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} />
      <text x="50%" y="50%" dy="0.35em" textAnchor="middle" className="rotate-90 fill-slate-600 text-[8px] font-semibold" style={{ transformOrigin: "center" }}>
        {value}
      </text>
    </svg>
  );
}

/** Rounded vertical bars, optionally paired (e.g. created vs completed). */
export function Bars({
  data, colors = ["#F59E0B", "#8B8CF5"], height = 140,
}: { data: { label: string; values: number[] }[]; colors?: string[]; height?: number }) {
  const max = Math.max(1, ...data.flatMap((d) => d.values));
  return (
    <div className="flex items-stretch justify-between gap-2" style={{ height }}>
      {data.map((d) => (
        <div key={d.label} className="flex flex-1 flex-col items-center gap-1.5">
          <div className="flex w-full flex-1 items-end justify-center gap-1">
            {d.values.map((v, i) => (
              <div key={i} className="relative flex h-full w-3 items-end rounded-full bg-slate-50 sm:w-4" title={`${v}`}>
                <div className="w-full rounded-full transition-all duration-500" style={{ height: `${(v / max) * 100}%`, background: colors[i], minHeight: v ? 6 : 0 }} />
              </div>
            ))}
          </div>
          <span className="text-[10px] text-slate-400">{d.label}</span>
        </div>
      ))}
    </div>
  );
}
