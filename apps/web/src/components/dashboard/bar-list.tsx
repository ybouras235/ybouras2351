import { type DashboardBreakdownRowDto } from '@financepilot/contracts';
import { toPlot } from './chart-utils';

/**
 * Classement horizontal (une seule série, une seule couleur) : nom, barre fine proportionnelle,
 * montant en bout de barre. Les lignes « non renseigné » et « autres » restent en fin de liste.
 */
export function BarList({
  rows,
  nameOf,
  format,
  label,
}: {
  rows: readonly DashboardBreakdownRowDto[];
  nameOf: (row: DashboardBreakdownRowDto) => string;
  format: (amount: string) => string;
  label: string;
}) {
  const max = Math.max(...rows.map((r) => toPlot(r.amount)), 1);
  return (
    <ul className="flex flex-col gap-3" aria-label={label}>
      {rows.map((row) => (
        <li key={`${row.type}-${row.id ?? ''}`} className="text-sm">
          <div className="flex items-baseline justify-between gap-3">
            <span className={row.type === 'item' ? 'truncate' : 'truncate text-muted-foreground'}>
              <bdi>{nameOf(row)}</bdi>
            </span>
            <span className="shrink-0 font-medium tabular-nums">{format(row.amount)}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-muted" aria-hidden="true">
            <div
              className="h-2 rounded-full bg-series-1"
              style={{ width: `${String(Math.max(1, (toPlot(row.amount) / max) * 100))}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}
