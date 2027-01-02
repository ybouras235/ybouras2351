import { useState } from 'react';
import { Button } from './common';

/** Shown by CSS in portrait only. Dismissible, because some phones have rotation locked. */
export function RotateHint() {
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return (
    <div className="rotate">
      <svg viewBox="0 0 64 64" width="72" aria-hidden="true"><rect x="20" y="8" width="24" height="44" rx="5" fill="none" stroke="currentColor" strokeWidth="4" /><path d="M8 44c2 8 9 13 17 13M21 51l5 6-6 5" fill="none" stroke="#ffd23e" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <p>Turn your phone sideways</p>
      <Button onClick={() => setHidden(true)}>Play upright</Button>
    </div>
  );
}
