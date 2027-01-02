import { useEffect, useState } from 'react';
import { audio } from './audio/AudioManager';
import { world } from './game/GameLoop';
import { GameScene } from './game/GameScene';
import { useGameControls } from './hooks/useGameControls';
import { useGame } from './store/gameStore';
import { GameHUD } from './ui/GameHUD';
import { MainMenu } from './ui/MainMenu';
import { MobileControls } from './ui/MobileControls';
import { PauseMenu } from './ui/PauseMenu';
import { ResultsScreen } from './ui/ResultsScreen';
import { RotateHint } from './ui/RotateHint';
import { Settings } from './ui/Settings';

/** Touch UI appears on touch-first devices, and on any device the moment it is touched. */
function useTouch() {
  const [touch, setTouch] = useState(() => matchMedia('(pointer: coarse)').matches);
  useEffect(() => {
    const on = () => setTouch(true);
    window.addEventListener('touchstart', on, { once: true, passive: true });
    return () => window.removeEventListener('touchstart', on);
  }, []);
  return touch;
}

export function App() {
  const { phase, settingsOpen, settings, ready } = useGame();
  const touch = useTouch();
  // Textures on the gantries use the webfont, so it has to be there before the scene is built.
  const [fonts, setFonts] = useState(false);
  useGameControls();

  useEffect(() => {
    const go = () => setFonts(true), t = setTimeout(go, 2500);
    document.fonts.load('900 78px "Archivo Variable"').then(go, go);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => world.on((e) => audio.onEvent(e)), []);
  useEffect(() => audio.setVolumes(settings.sound, settings.music), [settings.sound, settings.music]);
  useEffect(() => audio.setPaused(phase === 'paused'), [phase]);

  const inRun = phase === 'playing' || phase === 'paused';
  return (
    <div className={`app ${touch ? 'is-touch' : ''}`}>
      {fonts && <GameScene />}
      {inRun && <GameHUD touch={touch} />}
      {phase === 'playing' && touch && <MobileControls />}
      {phase === 'menu' && !settingsOpen && <MainMenu touch={touch} />}
      {phase === 'paused' && !settingsOpen && <PauseMenu />}
      {phase === 'results' && !settingsOpen && <ResultsScreen />}
      {settingsOpen && <Settings />}
      {touch && <RotateHint />}
      <div className={`loading ${ready ? 'done' : ''}`} aria-hidden={ready}><span>Building the mountain</span></div>
    </div>
  );
}
