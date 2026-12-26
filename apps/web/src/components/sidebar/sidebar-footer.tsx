'use client';

import { LogOut } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { FOOTER_NAVIGATION } from '@/lib/navigation-items';
import { useLogout } from '@/lib/use-logout';
import { useSession } from '../session-context';
import { SidebarNavigation } from './sidebar-navigation';
import { SidebarTooltip } from './sidebar-tooltip';

function initials(fullName: string): string {
  const words = fullName
    .replace(/\[[^\]]*\]/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return (
    words
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase() ?? '')
      .join('') || '?'
  ).slice(0, 2);
}

/** Bas de la sidebar : paramètres, profil et déconnexion. (Abonnement : à venir avec la facturation.) */
export function SidebarFooter({ onNavigate }: { onNavigate?: (() => void) | undefined }) {
  const t = useTranslations('sidebar');
  const { user } = useSession();
  const { logout, pending } = useLogout();

  return (
    <div className="border-t border-white/10 px-3 pb-3 pt-3">
      <SidebarNavigation
        items={FOOTER_NAVIGATION}
        label={t('accountNavigation')}
        onNavigate={onNavigate}
      />
      <div className="fp-sidebar-stack mt-2 flex items-center gap-3 rounded-2xl bg-white/5 p-1.5 ps-2">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/10 font-mono text-xs font-medium text-sidebar-foreground"
        >
          {initials(user.fullName)}
        </span>
        <div
          className="fp-sidebar-label fp-sidebar-expanded-only min-w-0 flex-1"
          data-testid="sidebar-profile"
        >
          <p className="truncate text-sm font-medium text-white">
            <bdi>{user.fullName}</bdi>
          </p>
          <p className="truncate text-xs text-sidebar-muted">
            <bdi>{user.email}</bdi>
          </p>
        </div>
        <SidebarTooltip label={t('logout')}>
          <button
            type="button"
            disabled={pending}
            onClick={logout}
            aria-label={t('logout')}
            className="flex size-9 shrink-0 items-center justify-center rounded-xl text-sidebar-muted outline-none transition-colors hover:bg-[var(--sidebar-hover)] hover:text-white focus-visible:ring-2 focus-visible:ring-white/80 disabled:opacity-50"
          >
            <LogOut aria-hidden="true" className="size-[1.125rem] rtl:-scale-x-100" />
          </button>
        </SidebarTooltip>
      </div>
    </div>
  );
}
