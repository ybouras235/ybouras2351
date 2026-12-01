'use client';

import { useLocale } from 'next-intl';
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react';
import { axisLabel, niceTicks } from './chart-utils';

export interface TimeSeries {
  key: string;
  label: string;
  /** Variable CSS de la couleur de la série (palette validée). */
  color: string;
  values: readonly (number | null)[];
  /** Valeurs déjà formatées (devise, locale) pour l'infobulle et le tableau. */
  formatted: readonly (string | null)[];
}

interface TimeChartProps {
  /** Libellés courts de l'axe et libellés complets de l'infobulle. */
  labels: readonly string[];
  longLabels: readonly string[];
  series: readonly TimeSeries[];
  mode: 'columns' | 'line';
  /** Résumé lu par les lecteurs d'écran (le détail est dans le tableau). */
  summary: string;
}

const HEIGHT = 240;
const MARGIN = { top: 12, right: 12, bottom: 28, left: 56 };

/**
 * Graphique temporel en SVG : colonnes groupées (≤ 2 séries) ou ligne avec voile.
 * Marques fines, grille discrète, infobulle au survol et au clavier (flèches), une seule échelle.
 */
export function TimeChart({ labels, longLabels, series, mode, summary }: TimeChartProps) {
  const locale = useLocale();
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);
  const gradientId = useId();

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(280, Math.floor(entry.contentRect.width)));
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, []);

  const count = labels.length;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const ticks = niceTicks(Math.min(0, ...all), Math.max(0, ...all));
  const yMin = ticks[0] ?? 0;
  const yMax = ticks.at(-1) ?? 1;
  const compact = Math.max(Math.abs(yMin), Math.abs(yMax)) >= 10_000;
  const plotWidth = width - MARGIN.left - MARGIN.right;
  const plotHeight = HEIGHT - MARGIN.top - MARGIN.bottom;
  const band = plotWidth / Math.max(1, count);
  const y = (value: number) =>
    MARGIN.top + plotHeight - ((value - yMin) / (yMax - yMin || 1)) * plotHeight;
  const xCenter = (index: number) => MARGIN.left + band * index + band / 2;
  const labelEvery = Math.max(1, Math.ceil(count / Math.floor(plotWidth / 56)));

  // Colonnes : épaisseur plafonnée à 24 px, 2 px d'écart entre les séries.
  const barWidth = Math.max(
    2,
    Math.min(24, (band * 0.7 - 2 * (series.length - 1)) / series.length),
  );
  const groupWidth = barWidth * series.length + 2 * (series.length - 1);

  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const delta = event.key === 'ArrowRight' ? 1 : -1;
      setActive((current) => Math.min(count - 1, Math.max(0, (current ?? -delta) + delta)));
    } else if (event.key === 'Escape') setActive(null);
  };

  const columnPath = (x: number, value: number) => {
    const base = y(0);
    const top = y(value);
    const h = Math.abs(base - top);
    if (h < 0.5) return '';
    const r = Math.min(4, h, barWidth / 2);
    // Arrondi côté donnée uniquement, base carrée.
    if (value >= 0) {
      return `M${x},${base}V${top + r}Q${x},${top} ${x + r},${top}H${x + barWidth - r}Q${x + barWidth},${top} ${x + barWidth},${top + r}V${base}Z`;
    }
    return `M${x},${base}V${top - r}Q${x},${top} ${x + r},${top}H${x + barWidth - r}Q${x + barWidth},${top} ${x + barWidth},${top - r}V${base}Z`;
  };

  const linePoints = (values: readonly (number | null)[]) =>
    values
      .map((v, i) => (v === null ? null : `${xCenter(i)},${y(v)}`))
      .filter((p): p is string => p !== null);

  return (
    <div ref={container} className="relative" dir="ltr">
      <svg
        width={width}
        height={HEIGHT}
        role="img"
        aria-label={summary}
        tabIndex={0}
        onKeyDown={onKey}
        onBlur={() => {
          setActive(null);
        }}
        onPointerLeave={() => {
          setActive(null);
        }}
        className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <defs>
          <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
            <stop
              offset="0%"
              stopColor={`var(${series[0]?.color ?? '--series-1'})`}
              stopOpacity="0.14"
            />
            <stop
              offset="100%"
              stopColor={`var(${series[0]?.color ?? '--series-1'})`}
              stopOpacity="0.02"
            />
          </linearGradient>
        </defs>
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={MARGIN.left}
              x2={width - MARGIN.right}
              y1={y(tick)}
              y2={y(tick)}
              stroke={tick === 0 ? 'var(--chart-axis)' : 'var(--chart-grid)'}
              strokeWidth={1}
            />
            <text
              x={MARGIN.left - 8}
              y={y(tick)}
              textAnchor="end"
              dominantBaseline="middle"
              className="fill-muted-foreground text-[11px] tabular-nums"
            >
              {axisLabel(tick, locale, compact)}
            </text>
          </g>
        ))}
        {labels.map((label, index) =>
          index % labelEvery === 0 ? (
            <text
              key={`x-${String(index)}`}
              x={xCenter(index)}
              y={HEIGHT - 8}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px]"
            >
              {label}
            </text>
          ) : null,
        )}

        {active !== null ? (
          mode === 'line' ? (
            <line
              x1={xCenter(active)}
              x2={xCenter(active)}
              y1={MARGIN.top}
              y2={MARGIN.top + plotHeight}
              stroke="var(--chart-axis)"
              strokeWidth={1}
            />
          ) : (
            <rect
              x={MARGIN.left + band * active}
              y={MARGIN.top}
              width={band}
              height={plotHeight}
              className="fill-muted"
              opacity={0.6}
            />
          )
        ) : null}

        {mode === 'columns'
          ? series.map((s, si) =>
              s.values.map((value, index) =>
                value === null ? null : (
                  <path
                    key={`${s.key}-${String(index)}`}
                    d={columnPath(xCenter(index) - groupWidth / 2 + si * (barWidth + 2), value)}
                    fill={`var(${s.color})`}
                  />
                ),
              ),
            )
          : series.map((s) => {
              const points = linePoints(s.values);
              if (points.length === 0) return null;
              const first = s.values.findIndex((v) => v !== null);
              const last =
                s.values.length - 1 - [...s.values].reverse().findIndex((v) => v !== null);
              return (
                <g key={s.key}>
                  <polygon
                    points={`${xCenter(first)},${y(Math.max(0, yMin))} ${points.join(' ')} ${xCenter(last)},${y(Math.max(0, yMin))}`}
                    fill={`url(#${gradientId})`}
                  />
                  <polyline
                    points={points.join(' ')}
                    fill="none"
                    stroke={`var(${s.color})`}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />
                  {[active ?? last].map((index) => {
                    const v = s.values[index];
                    return v === null || v === undefined ? null : (
                      <circle
                        key="dot"
                        cx={xCenter(index)}
                        cy={y(v)}
                        r={4}
                        fill={`var(${s.color})`}
                        stroke="var(--surface)"
                        strokeWidth={2}
                      />
                    );
                  })}
                </g>
              );
            })}

        {/* Zones de survol : toute la hauteur de chaque regroupement. */}
        {labels.map((_, index) => (
          <rect
            key={`hit-${String(index)}`}
            x={MARGIN.left + band * index}
            y={MARGIN.top}
            width={band}
            height={plotHeight}
            fill="transparent"
            onPointerEnter={() => {
              setActive(index);
            }}
          />
        ))}
      </svg>

      {active !== null ? (
        <div
          role="status"
          className="pointer-events-none absolute top-0 z-10 min-w-36 rounded-lg border bg-surface px-3 py-2 text-xs shadow-lg"
          style={{
            left: Math.min(Math.max(0, xCenter(active) - 72), width - 160),
          }}
        >
          <p className="mb-1 text-muted-foreground">{longLabels[active]}</p>
          {series.map((s) => (
            <p key={s.key} className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-0.5 w-3 rounded"
                style={{ background: `var(${s.color})` }}
              />
              <strong className="tabular-nums">{s.formatted[active] ?? '—'}</strong>
              <span className="text-muted-foreground">{s.label}</span>
            </p>
          ))}
        </div>
      ) : null}
    </div>
  );
}
