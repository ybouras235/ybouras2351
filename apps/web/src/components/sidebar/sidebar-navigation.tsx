'use client';

import { hasPermission } from '@financepilot/contracts';
import { useTranslations } from 'next-intl';
import { useLayoutEffect, useRef } from 'react';
import { usePathname } from '@/i18n/navigation';
import { isActivePath, type NavigationItem } from '@/lib/navigation-items';
import { useOrganization } from '../session-context';
import { SidebarNavigationItem } from './sidebar-navigation-item';

interface SidebarNavigationProps {
  items: readonly NavigationItem[];
  /** Nom accessible du bloc de navigation. */
  label: string;
  onNavigate?: (() => void) | undefined;
}

/**
 * Liste de liens de la sidebar, filtrée selon les permissions du rôle.
 * La capsule claire de l'élément actif est un calque unique qui glisse vers la nouvelle page
 * (transform), au lieu d'apparaître brutalement. Avant la première mesure, le lien actif
 * porte lui-même la capsule (rendu serveur sans clignotement).
 */
export function SidebarNavigation({ items, label, onNavigate }: SidebarNavigationProps) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const organization = useOrganization();
  const listRef = useRef<HTMLDivElement>(null);
  const capsuleRef = useRef<HTMLSpanElement>(null);
  const placed = useRef(false);

  const visible = items.filter((item) => hasPermission(organization.myRole, item.permission));

  useLayoutEffect(() => {
    const list = listRef.current;
    const capsule = capsuleRef.current;
    if (!list || !capsule) return;

    const place = () => {
      const active = list.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active) {
        capsule.style.opacity = '0';
        return;
      }
      // Mesure du <li> : le parent direct du lien est l'enveloppe « display: contents » de l'infobulle.
      const item = active.closest('li') ?? active;
      if (!placed.current) {
        // Première position : pas d'animation depuis le haut de la liste.
        capsule.style.transition = 'none';
      }
      capsule.style.transform = `translateY(${item.offsetTop}px)`;
      capsule.style.height = `${active.offsetHeight}px`;
      capsule.style.opacity = '1';
      if (!placed.current) {
        capsule.getBoundingClientRect(); // force le calcul de la position avant de réactiver la transition
        capsule.style.transition = '';
        placed.current = true;
        list.dataset.ready = 'true';
      }
    };

    place();
    const observer = new ResizeObserver(place);
    observer.observe(list);
    return () => {
      observer.disconnect();
    };
  }, [pathname]);

  return (
    <nav aria-label={label}>
      <div ref={listRef} data-ready="false" className="group/nav relative">
        <span
          ref={capsuleRef}
          aria-hidden="true"
          data-testid="sidebar-capsule"
          className="pointer-events-none absolute inset-x-0 top-0 z-0 rounded-2xl [background:var(--sidebar-capsule)] opacity-0 shadow-[0_6px_16px_-6px_rgb(0_0_0/0.45)] transition-[transform,height,opacity] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] motion-reduce:transition-none"
        />
        <ul className="flex flex-col gap-1">
          {visible.map((item) => {
            const href = `/o/${organization.id}${item.href}`;
            return (
              <li key={item.key}>
                <SidebarNavigationItem
                  href={href}
                  label={t(item.key)}
                  icon={item.icon}
                  active={isActivePath(pathname, href)}
                  onNavigate={onNavigate}
                />
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
