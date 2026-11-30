'use client';

import { Menu, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { EmailVerificationBanner } from './email-verification-banner';
import { LocaleSwitcher } from './locale-switcher';
import { OrganizationSwitcher } from './organization-switcher';
import { UserMenu } from './user-menu';
import { SidebarNav } from './sidebar-nav';

/**
 * Structure de l'application : barre latérale (fixe sur desktop, tiroir sur mobile/tablette),
 * en-tête et zone de contenu. Toutes les marges utilisent des propriétés logiques (RTL).
 */
export function AppShell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);

  // Le tiroir se ferme au clic sur un lien (onNavigate), sur le fond, ou avec la touche Échap.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_1fr]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2 focus:shadow"
      >
        {t('common.skipToContent')}
      </a>

      {open ? (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => {
            setOpen(false);
          }}
        />
      ) : null}

      <aside
        id="sidebar"
        className={cn(
          'fixed inset-y-0 start-0 z-40 flex w-64 flex-col overflow-y-auto bg-sidebar p-4 text-sidebar-foreground transition-transform lg:sticky lg:top-0 lg:h-dvh',
          // Masquée hors écran sur mobile/tablette tant que le tiroir est fermé (sens selon LTR/RTL).
          !open && 'max-lg:invisible max-lg:ltr:-translate-x-full max-lg:rtl:translate-x-full',
        )}
      >
        <div className="mb-4 flex items-center justify-between px-3">
          <div>
            <p className="text-lg font-semibold text-white">{t('common.appName')}</p>
            <p className="text-xs text-sidebar-muted">{t('common.tagline')}</p>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="text-sidebar-foreground hover:bg-sidebar-active lg:hidden"
            aria-label={t('nav.closeMenu')}
            onClick={() => {
              setOpen(false);
            }}
          >
            <X aria-hidden="true" />
          </Button>
        </div>
        <div className="mb-4 px-1">
          <OrganizationSwitcher />
        </div>
        <SidebarNav
          onNavigate={() => {
            setOpen(false);
          }}
        />
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/95 px-4 backdrop-blur lg:px-8">
          <Button
            variant="outline"
            size="icon"
            className="lg:hidden"
            aria-label={t('nav.openMenu')}
            aria-controls="sidebar"
            aria-expanded={open}
            onClick={() => {
              setOpen(true);
            }}
          >
            <Menu aria-hidden="true" />
          </Button>
          <span className="font-semibold lg:hidden">{t('common.appName')}</span>
          <div className="ms-auto flex items-center gap-2">
            <LocaleSwitcher />
            <UserMenu />
          </div>
        </header>
        <EmailVerificationBanner />
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 py-6 focus:outline-none lg:px-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
