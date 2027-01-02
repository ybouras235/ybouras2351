import { useGame } from '../store/gameStore';
import { Button, fmt, fmtTime } from './common';

export function ResultsScreen() {
  const { result: r, best, newBest, start, toMenu } = useGame();
  if (!r) return null;
  const done = r.outcome === 'finished';
  const rows: [string, string][] = [
    ['Time', fmtTime(r.time)], ['Distance', `${fmt(r.distance)} m`], ['Tricks landed', fmt(r.tricks)],
    ['Highest combo', `×${r.bestCombo}`], ['Top speed', `${fmt(r.topSpeed * 3.6)} km/h`], ['Bails', fmt(r.bails)],
  ];
  return (
    <div className="overlay results" role="dialog" aria-label="Results">
      <section className="panel">
        <h2>{done ? 'Finished' : 'Wiped out'}</h2>
        {!done && <p className="note">Five bails ends the run. Slide into tight bends and hop what you can’t dodge.</p>}
        <div className="final">
          <strong>{fmt(r.score)}</strong>
          <span className={newBest ? 'gold' : ''}>{newBest ? 'New best score' : `Best ${fmt(best.score)}`}</span>
        </div>
        <dl className="rows">{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        <div className="row">
          <Button variant="primary" autoFocus onClick={start}>{done ? 'Ride again' : 'Try again'}</Button>
          <Button onClick={toMenu}>Main menu</Button>
        </div>
      </section>
    </div>
  );
}
