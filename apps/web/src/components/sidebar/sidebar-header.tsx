'use client';

import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';
import { useSidebar } from './sidebar-context';
import { SidebarTooltip } from './sidebar-tooltip';

const iconButton =
  'flex size-9 shrink-0 items-center justify-center rounded-xl text-sidebar-muted outline-none transition-colors hover:bg-[var(--sidebar-hover)] hover:text-white focus-visible:ring-2 focus-visible:ring-white/80';

/** Logo, nom du produit et bouton de réduction / d'expansion (ou de fermeture du tiroir). */
export function SidebarHeader() {
  const t = useTranslations();
  const { isCollapsed, isDesktop, toggle, setMobileOpen } = useSidebar();
  const toggleLabel = isCollapsed ? t('sidebar.expand') : t('sidebar.collapse');
  const ToggleIcon = isCollapsed ? PanelLeftOpen : PanelLeftClose;

  const toggleButton = (className: string) => (
    <SidebarTooltip label={toggleLabel}>
      <button
        type="button"
        className={cn(iconButton, className)}
        aria-label={toggleLabel}
        aria-controls="sidebar"
        aria-expanded={!isCollapsed}
        onClick={toggle}
      >
        <ToggleIcon aria-hidden="true" className="size-5 rtl:-scale-x-100" />
      </button>
    </SidebarTooltip>
  );

  return (
    <div className="px-3 pt-4">
      <div className="flex h-11 items-center gap-3 ps-1.5">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-sky-300 via-blue-500 to-indigo-600 text-sm font-bold text-white shadow-[0_6px_16px_-4px_rgb(59_130_246/0.7)]"
        >
          FP
        </span>
        <div className="fp-sidebar-label min-w-0 flex-1">
          <p className="truncate text-base font-semibold text-white">{t('common.appName')}</p>
          <p className="truncate text-[0.6875rem] text-sidebar-muted">{t('common.tagline')}</p>
        </div>
        {isDesktop ? (
          <div className="fp-sidebar-expanded-only">{toggleButton('')}</div>
        ) : (
          <button
            type="button"
            className={iconButton}
            aria-label={t('nav.closeMenu')}
            onClick={() => {
              setMobileOpen(false);
            }}
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        )}
      </div>
      {/* En mode compact, le bouton d'expansion passe sous le logo. */}
      {isDesktop ? (
        <div className="fp-sidebar-collapsed-only mt-2 justify-center">{toggleButton('')}</div>
      ) : null}
    </div>
  );
}
