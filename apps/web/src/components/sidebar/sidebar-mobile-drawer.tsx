'use client';

import { useEffect } from 'react';
import { useSidebar } from './sidebar-context';

/**
 * Comportement « tiroir » sous 768 px : voile cliquable derrière la sidebar, fermeture par Échap,
 * blocage du défilement de la page, et focus placé dans le tiroir puis rendu au bouton d'ouverture.
 */
export function SidebarMobileDrawer() {
  const { isDesktop, mobileOpen, setMobileOpen } = useSidebar();
  const open = mobileOpen && !isDesktop;

  useEffect(() => {
    if (!open) return;
    const opener = document.activeElement as HTMLElement | null;
    document.querySelector<HTMLElement>('#sidebar a, #sidebar button')?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKey);
      opener?.focus();
    };
  }, [open, setMobileOpen]);

  // Repasser en desktop ferme le tiroir.
  useEffect(() => {
    if (isDesktop && mobileOpen) setMobileOpen(false);
  }, [isDesktop, mobileOpen, setMobileOpen]);

  return (
    <div
      aria-hidden="true"
      data-testid="sidebar-overlay"
      className={
        open
          ? 'fixed inset-0 z-30 bg-slate-950/40 backdrop-blur-[2px] transition-opacity duration-300 motion-reduce:transition-none md:hidden'
          : 'pointer-events-none fixed inset-0 z-30 opacity-0 md:hidden'
      }
      onClick={() => {
        setMobileOpen(false);
      }}
    />
  );
}
