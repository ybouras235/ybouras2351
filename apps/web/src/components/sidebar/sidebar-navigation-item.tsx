'use client';

import type { LucideIcon } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { SidebarTooltip } from './sidebar-tooltip';

export const sidebarItemClass =
  'relative z-10 flex h-11 w-full items-center gap-3 rounded-2xl px-4 text-sm outline-none transition-colors duration-200 focus-visible:ring-2 focus-visible:ring-white/80 motion-reduce:transition-none';

interface SidebarNavigationItemProps {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  onNavigate?: (() => void) | undefined;
}

/**
 * Lien de la sidebar. L'élément actif a un texte foncé posé sur la capsule claire
 * (dessinée par SidebarNavigation pour pouvoir glisser d'un élément à l'autre).
 */
export function SidebarNavigationItem({
  href,
  label,
  icon: Icon,
  active,
  onNavigate,
}: SidebarNavigationItemProps) {
  return (
    <SidebarTooltip label={label}>
      <Link
        href={href}
        onClick={onNavigate}
        aria-label={label}
        aria-current={active ? 'page' : undefined}
        className={cn(
          sidebarItemClass,
          active
            ? 'font-semibold text-[var(--sidebar-capsule-foreground)] group-data-[ready=false]/nav:[background:var(--sidebar-capsule)]'
            : 'text-sidebar-muted hover:bg-[var(--sidebar-hover)] hover:text-white',
        )}
      >
        <Icon aria-hidden="true" className="size-5 shrink-0" strokeWidth={active ? 2.25 : 1.75} />
        <span className="fp-sidebar-label truncate">{label}</span>
      </Link>
    </SidebarTooltip>
  );
}
