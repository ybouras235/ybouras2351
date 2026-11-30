'use client';

import { type HealthResponse, healthResponseSchema } from '@financepilot/contracts';
import { CircleCheck, CircleX, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

type State =
  { kind: 'loading' } | { kind: 'loaded'; health: HealthResponse } | { kind: 'unreachable' };

/** Interroge /api/v1/health via le rewrite Next.js (même origine que le navigateur). */
async function fetchHealth(): Promise<HealthResponse | null> {
  try {
    const response = await fetch('/api/v1/health', { cache: 'no-store' });
    const parsed = healthResponseSchema.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function StatusPanel() {
  const t = useTranslations('status');
  const [state, setState] = useState<State>({ kind: 'loading' });

  // Incrémenté par le bouton « Actualiser » pour relancer la vérification.
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void fetchHealth().then((health) => {
      if (!cancelled) setState(health ? { kind: 'loaded', health } : { kind: 'unreachable' });
    });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const refresh = () => {
    setState({ kind: 'loading' });
    setAttempt((value) => value + 1);
  };

  const overall =
    state.kind === 'loaded' ? (state.health.status === 'ok' ? 'ok' : 'degraded') : state.kind;

  const rows =
    state.kind === 'loaded'
      ? ([
          ['api', 'up'],
          ['database', state.health.checks.database],
          ['redis', state.health.checks.redis],
        ] as const)
      : state.kind === 'unreachable'
        ? ([['api', 'down']] as const)
        : [];

  return (
    <section className="max-w-xl rounded-xl border bg-surface p-6" aria-labelledby="status-overall">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 id="status-overall" className="text-sm font-medium text-muted-foreground">
            {t('overall')}
          </h2>
          <p
            role="status"
            aria-live="polite"
            data-testid="status-overall"
            className="mt-1 text-xl font-semibold"
          >
            {overall === 'loading' ? t('loading') : t(overall)}
          </p>
          {state.kind === 'loaded' ? (
            <p className="mt-1 text-xs text-muted-foreground">
              {t('version', { version: state.health.version })}
            </p>
          ) : null}
        </div>
        <Button variant="outline" size="sm" disabled={state.kind === 'loading'} onClick={refresh}>
          <RefreshCw
            aria-hidden="true"
            className={cn(state.kind === 'loading' && 'animate-spin')}
          />
          {t('refresh')}
        </Button>
      </div>

      <ul className="mt-6 divide-y">
        {rows.map(([key, value]) => (
          <li
            key={key}
            className="flex items-center justify-between py-3 text-sm"
            data-testid={`status-${key}`}
          >
            <span>{t(key)}</span>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium',
                value === 'up' ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger',
              )}
            >
              {value === 'up' ? (
                <CircleCheck aria-hidden="true" className="size-3.5" />
              ) : (
                <CircleX aria-hidden="true" className="size-3.5" />
              )}
              {t(value)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
