'use client';

import { type ReactNode, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSidebar } from './sidebar-context';

interface Position {
  top: number;
  /** Distance au bord de départ de la fenêtre (gauche en LTR, droite en RTL). */
  inset: number;
  rtl: boolean;
}

/**
 * Infobulle affichée à côté de la sidebar compacte, au survol comme au focus clavier.
 * Purement visuelle (aria-hidden) : l'élément porte déjà son nom accessible.
 * Rendue dans le body pour ne pas être rognée par la sidebar.
 */
export function SidebarTooltip({ label, children }: { label: string; children: ReactNode }) {
  const { isCollapsed } = useSidebar();
  const [position, setPosition] = useState<Position | null>(null);

  useEffect(() => {
    if (!position) return;
    const hide = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPosition(null);
    };
    window.addEventListener('keydown', hide);
    return () => {
      window.removeEventListener('keydown', hide);
    };
  }, [position]);

  const show = (element: HTMLElement) => {
    if (!isCollapsed) return;
    const rect = element.getBoundingClientRect();
    const sidebar = element.closest('.fp-sidebar')?.getBoundingClientRect() ?? rect;
    const rtl = document.documentElement.dir === 'rtl';
    setPosition({
      top: rect.top + rect.height / 2,
      inset: rtl ? window.innerWidth - sidebar.left + 10 : sidebar.right + 10,
      rtl,
    });
  };
  const hide = () => {
    setPosition(null);
  };

  return (
    <div
      className="contents"
      onPointerEnter={(event) => {
        show(event.currentTarget.firstElementChild as HTMLElement);
      }}
      onPointerLeave={hide}
      onFocus={(event) => {
        show(event.target);
      }}
      onBlur={hide}
    >
      {children}
      {position && isCollapsed
        ? createPortal(
            <span
              aria-hidden="true"
              data-testid="sidebar-tooltip"
              className="pointer-events-none fixed z-50 -translate-y-1/2 whitespace-nowrap rounded-xl border border-white/10 bg-[var(--sidebar-glass-top)] px-3 py-1.5 text-xs font-medium text-white shadow-lg backdrop-blur-md animate-in fade-in-0 zoom-in-95 motion-reduce:animate-none"
              style={{ top: position.top, [position.rtl ? 'right' : 'left']: position.inset }}
            >
              {label}
            </span>,
            document.body,
          )
        : null}
    </div>
  );
}
