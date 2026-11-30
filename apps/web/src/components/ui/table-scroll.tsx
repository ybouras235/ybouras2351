import type { ReactNode } from 'react';

/**
 * Conteneur de tableau défilant horizontalement sur petit écran. Il est focalisable et nommé
 * pour que la zone soit parcourable au clavier (WCAG 2.1.1).
 */
export function TableScroll({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="overflow-x-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    >
      {children}
    </div>
  );
}
