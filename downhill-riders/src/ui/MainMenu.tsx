import { useGame } from '../store/gameStore';
import { Button, fmt, fmtTime, goFullscreen } from './common';

export function MainMenu({ touch }: { touch: boolean }) {
  const { start, openSettings, best } = useGame();
  return (
    <main className="menu">
      <div className="menu-col">
        <h1 className="logo"><span>Downhill</span><span>Riders</span></h1>
        <p className="tagline">Ride fast. Slide hard. Master the road.</p>
        <nav className="menu-actions">
          <Button variant="primary" autoFocus onClick={() => { if (touch) void goFullscreen(); start(); }}>Play</Button>
          <Button onClick={() => openSettings(true)}>Settings</Button>
          {!touch && document.fullscreenEnabled && <Button onClick={() => void goFullscreen()}>Full screen</Button>}
        </nav>
        <dl className="best">
          <div><dt>Best score</dt><dd>{fmt(best.score)}</dd></div>
          {best.time !== null && <div><dt>Best time</dt><dd>{fmtTime(best.time)}</dd></div>}
        </dl>
      </div>
      {!touch && (
        <ul className="keys">
          <li><kbd>←</kbd><kbd>→</kbd> steer</li><li><kbd>↑</kbd> tuck</li><li><kbd>↓</kbd> brake</li>
          <li><kbd>Shift</kbd> slide</li><li><kbd>Space</kbd> jump</li><li><kbd>E</kbd> flip</li><li><kbd>Q</kbd> spin</li>
        </ul>
      )}
    </main>
  );
}
