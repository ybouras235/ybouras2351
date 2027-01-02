import { useGame, type Settings as S } from '../store/gameStore';
import { Button } from './common';

function Slider({ label, k, min = 0, max = 1 }: { label: string; k: Exclude<keyof S, 'quality' | 'auto'>; min?: number; max?: number }) {
  const value = useGame((s) => s.settings[k]), set = useGame((s) => s.set);
  return (
    <label className="field">
      <span>{label}</span>
      <input type="range" min={min} max={max} step={0.05} value={value} onChange={(e) => set(k, Number(e.target.value))} />
      <output>{Math.round(value * 100)}%</output>
    </label>
  );
}

export function Settings() {
  const { settings, set, openSettings } = useGame();
  return (
    <div className="overlay" role="dialog" aria-label="Settings">
      <section className="panel wide">
        <h2>Settings</h2>
        <div className="fields">
          <Slider label="Sound" k="sound" />
          <Slider label="Music" k="music" />
          <Slider label="Steering" k="controls" min={0.6} max={1.5} />
          <Slider label="Camera" k="camera" min={0.5} max={1.6} />
          <fieldset className="field">
            <span id="gq">Graphics</span>
            <div className="seg" role="radiogroup" aria-labelledby="gq">
              {(['low', 'medium', 'high'] as const).map((q) => (
                <button type="button" key={q} role="radio" aria-checked={settings.quality === q} onClick={() => set('quality', q)}>{q}</button>
              ))}
            </div>
          </fieldset>
        </div>
        <Button variant="primary" onClick={() => openSettings(false)}>Done</Button>
      </section>
    </div>
  );
}
