import type { ButtonHTMLAttributes } from 'react';
import { audio } from '../audio/AudioManager';

export function Button({ variant = 'plain', onClick, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'plain' }) {
  return <button type="button" className={`btn btn-${variant}`} onPointerEnter={(e) => e.pointerType === 'mouse' && audio.ui('hover')} onClick={(e) => { audio.ui(); onClick?.(e); }} {...rest} />;
}

export const fmtTime = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}.${Math.floor((t * 10) % 10)}`;
export const fmt = (n: number) => Math.round(n).toLocaleString('en-US');

/** Best effort: browsers may refuse either of these, and the game plays fine without them. */
export async function goFullscreen() {
  try {
    if (!document.fullscreenElement) await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    await (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape');
  } catch { /* unsupported or denied */ }
}
