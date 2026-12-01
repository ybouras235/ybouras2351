'use client';

import { DASHBOARD_PERIODS, type DashboardPeriod } from '@financepilot/contracts';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';

export interface PeriodState {
  period: DashboardPeriod;
  from: string;
  to: string;
  compare: boolean;
}

/** Filtres du tableau de bord, sur une seule ligne au-dessus des indicateurs. */
export function PeriodFilter({
  value,
  onChange,
}: {
  value: PeriodState;
  onChange: (next: PeriodState) => void;
}) {
  const t = useTranslations('dashboard');
  const id = useId();
  const [from, setFrom] = useState(value.from);
  const [to, setTo] = useState(value.to);
  // Retour immédiat : l'URL (source de vérité) suit après la navigation.
  const [compare, setCompare] = useState(value.compare);
  const customValid = from !== '' && to !== '' && to >= from;

  return (
    <form
      aria-label={t('filters')}
      className="flex flex-wrap items-end gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (customValid) onChange({ ...value, period: 'custom', from, to });
      }}
    >
      <div className="flex flex-col gap-1 text-sm">
        <label htmlFor={`${id}-period`} className="font-medium">
          {t('period')}
        </label>
        <Select
          id={`${id}-period`}
          value={value.period}
          className="min-w-48"
          onChange={(event) => {
            const period = event.target.value as DashboardPeriod;
            if (period !== 'custom') onChange({ ...value, period, from: '', to: '' });
            else onChange({ ...value, period });
          }}
        >
          {DASHBOARD_PERIODS.map((period) => (
            <option key={period} value={period}>
              {t(`periods.${period}`)}
            </option>
          ))}
        </Select>
      </div>
      {value.period === 'custom' ? (
        <>
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor={`${id}-from`} className="font-medium">
              {t('from')}
            </label>
            <Input
              id={`${id}-from`}
              type="date"
              value={from}
              onChange={(event) => {
                setFrom(event.target.value);
              }}
            />
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <label htmlFor={`${id}-to`} className="font-medium">
              {t('to')}
            </label>
            <Input
              id={`${id}-to`}
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => {
                setTo(event.target.value);
              }}
            />
          </div>
          <Button type="submit" variant="outline" disabled={!customValid}>
            {t('apply')}
          </Button>
        </>
      ) : null}
      <label className="flex items-center gap-2 pb-2 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-[var(--primary)]"
          checked={compare}
          onChange={(event) => {
            setCompare(event.target.checked);
            onChange({ ...value, compare: event.target.checked });
          }}
        />
        {t('compare')}
      </label>
    </form>
  );
}
