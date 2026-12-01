'use client';

import { type ForecastPointDto } from '@financepilot/contracts';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { axisLabel, niceTicks, toPlot } from '@/components/dashboard/chart-utils';
import { formatAmount } from '@/lib/money-format';

const HEIGHT = 260;
const MARGIN = { top: 12, right: 16, bottom: 28, left: 60 };

/**
 * Solde réel (trait plein), prévision centrale (pointillés : estimation, pas un fait) et
 * fourchette optimiste–prudente (voile). Le seuil d'alerte est une ligne de référence.
 */
export function ForecastChart({
  points,
  currency,
  threshold,
  summary,
}: {
  points: ForecastPointDto[];
  currency: string;
  threshold: string | null;
  summary: string;
}) {
  const t = useTranslations('forecast');
  const locale = useLocale();
  const format = useFormatter();
  const container = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [active, setActive] = useState<number | null>(null);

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

  const values = points.flatMap((p) =>
    [p.actual, p.optimistic, p.central, p.prudent]
      .filter((v): v is string => v !== null)
      .map(toPlot),
  );
  if (threshold) values.push(toPlot(threshold));
  const ticks = niceTicks(Math.min(0, ...values), Math.max(0, ...values));
  const yMin = ticks[0] ?? 0;
  const yMax = ticks.at(-1) ?? 1;
  const compact = Math.max(Math.abs(yMin), Math.abs(yMax)) >= 10_000;
  const plotW = width - MARGIN.left - MARGIN.right;
  const plotH = HEIGHT - MARGIN.top - MARGIN.bottom;
  const step = plotW / Math.max(1, points.length - 1);
  const x = (i: number) => MARGIN.left + i * step;
  const y = (v: number) => MARGIN.top + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;
  const line = (key: keyof Omit<ForecastPointDto, 'date'>) =>
    points
      .flatMap((p, i) => (p[key] === null ? [] : [`${String(x(i))},${String(y(toPlot(p[key])))}`]))
      .join(' ');
  const band = (() => {
    const upper = points.flatMap((p, i) =>
      p.optimistic === null ? [] : [`${String(x(i))},${String(y(toPlot(p.optimistic)))}`],
    );
    const lower = points
      .flatMap((p, i) =>
        p.prudent === null ? [] : [`${String(x(i))},${String(y(toPlot(p.prudent)))}`],
      )
      .reverse();
    return upper.length > 0 ? [...upper, ...lower].join(' ') : '';
  })();
  const todayIndex = points.findIndex((p) => p.central !== null);
  const labelEvery = Math.max(1, Math.ceil(points.length / Math.floor(plotW / 64)));
  const date = (value: string) =>
    format.dateTime(new Date(`${value}T12:00:00Z`), { day: 'numeric', month: 'short' });
  const money = (value: string | null) =>
    value === null ? '—' : formatAmount(value, currency, locale);

  const onKey = (event: KeyboardEvent) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    event.preventDefault();
    const delta = event.key === 'ArrowRight' ? 1 : -1;
    setActive((current) =>
      Math.min(points.length - 1, Math.max(0, (current ?? todayIndex) + delta)),
    );
  };
  const point = active === null ? null : points[active];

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
        onPointerMove={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          const index = Math.round((event.clientX - box.left - MARGIN.left) / step);
          setActive(Math.min(points.length - 1, Math.max(0, index)));
        }}
        className="block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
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
        {points.map((p, i) =>
          i % labelEvery === 0 ? (
            <text
              key={p.date}
              x={x(i)}
              y={HEIGHT - 8}
              textAnchor="middle"
              className="fill-muted-foreground text-[11px]"
            >
              {date(p.date)}
            </text>
          ) : null,
        )}
        {todayIndex >= 0 ? (
          <line
            x1={x(todayIndex)}
            x2={x(todayIndex)}
            y1={MARGIN.top}
            y2={MARGIN.top + plotH}
            stroke="var(--chart-axis)"
            strokeWidth={1}
          />
        ) : null}
        {threshold ? (
          <line
            x1={MARGIN.left}
            x2={width - MARGIN.right}
            y1={y(toPlot(threshold))}
            y2={y(toPlot(threshold))}
            stroke="var(--danger)"
            strokeWidth={1}
          />
        ) : null}
        {band ? <polygon points={band} fill="var(--series-1)" opacity={0.12} /> : null}
        <polyline
          points={line('central')}
          fill="none"
          stroke="var(--series-1)"
          strokeWidth={2}
          strokeDasharray="6 4"
          strokeLinecap="round"
        />
        <polyline
          points={line('actual')}
          fill="none"
          stroke="var(--series-1)"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {active !== null ? (
          <line
            x1={x(active)}
            x2={x(active)}
            y1={MARGIN.top}
            y2={MARGIN.top + plotH}
            stroke="var(--foreground)"
            strokeOpacity={0.3}
            strokeWidth={1}
          />
        ) : null}
      </svg>
      {point ? (
        <div
          role="status"
          className="pointer-events-none absolute top-0 z-10 min-w-44 rounded-lg border bg-surface px-3 py-2 text-xs shadow-lg"
          style={{ left: Math.min(Math.max(0, x(active ?? 0) - 88), width - 190) }}
        >
          <p className="mb-1 text-muted-foreground">
            {format.dateTime(new Date(`${point.date}T12:00:00Z`), { dateStyle: 'medium' })}
          </p>
          {point.actual !== null && point.central === null ? (
            <p>
              <strong className="tabular-nums">{money(point.actual)}</strong>{' '}
              <span className="text-muted-foreground">{t('legend.actual')}</span>
            </p>
          ) : (
            <>
              <p>
                <strong className="tabular-nums">{money(point.central)}</strong>{' '}
                <span className="text-muted-foreground">{t('scenarios.central')}</span>
              </p>
              <p className="text-muted-foreground">
                {t('rangeTooltip', {
                  prudent: money(point.prudent),
                  optimistic: money(point.optimistic),
                })}
              </p>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
