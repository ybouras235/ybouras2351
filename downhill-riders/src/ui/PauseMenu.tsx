import { useGame } from '../store/gameStore';
import { Button } from './common';

export function PauseMenu() {
  const { resume, start, openSettings, toMenu } = useGame();
  return (
    <div className="overlay" role="dialog" aria-label="Paused">
      <section className="panel">
        <h2>Paused</h2>
        <div className="stack">
          <Button variant="primary" autoFocus onClick={resume}>Resume</Button>
          <Button onClick={start}>Restart</Button>
          <Button onClick={() => openSettings(true)}>Settings</Button>
          <Button onClick={toMenu}>Main menu</Button>
        </div>
      </section>
    </div>
  );
}
