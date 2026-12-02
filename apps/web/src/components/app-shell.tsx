'use client';

import { Menu } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import type { SidebarPreference } from '@/lib/sidebar-preference';
import { DeletionBanner } from './deletion-banner';
import { EmailVerificationBanner } from './email-verification-banner';
import { LocaleSwitcher } from './locale-switcher';
import { NotificationBell } from './notifications/notification-bell';
import { useOrganization } from './session-context';
import { Sidebar } from './sidebar/sidebar';
import { SidebarProvider, useSidebar } from './sidebar/sidebar-context';
import { SidebarMobileDrawer } from './sidebar/sidebar-mobile-drawer';

/**
 * Structure de l'espace d'une organisation : sidebar flottante et contenu principal.
 * La marge du contenu suit la largeur de la sidebar (CSS .fp-main) : rien n'est masqué.
 */
export function AppShell({
  initialSidebar,
  children,
}: {
  initialSidebar: SidebarPreference;
  children: ReactNode;
}) {
  return (
    <SidebarProvider initialPreference={initialSidebar}>
      <ShellLayout>{children}</ShellLayout>
    </SidebarProvider>
  );
}

function ShellLayout({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const organization = useOrganization();
  const { preference, isDesktop, mobileOpen, setMobileOpen } = useSidebar();
  // Tiroir ouvert sur mobile : le contenu n'est plus atteignable au clavier ni par les lecteurs d'écran.
  const contentInert = mobileOpen && !isDesktop;

  return (
    <div className="fp-shell min-h-dvh" data-sidebar={preference}>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-surface focus:px-4 focus:py-2 focus:shadow"
      >
        {t('common.skipToContent')}
      </a>

      <Sidebar />
      <SidebarMobileDrawer />

      <div className="fp-main flex min-h-dvh min-w-0 flex-col" inert={contentInert}>
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/90 px-4 backdrop-blur md:mt-3 md:me-3 md:rounded-2xl md:border md:px-6">
          <Button
            variant="outline"
            size="icon"
            className="md:hidden"
            aria-label={t('nav.openMenu')}
            aria-controls="sidebar"
            aria-expanded={mobileOpen}
            onClick={() => {
              setMobileOpen(true);
            }}
          >
            <Menu aria-hidden="true" />
          </Button>
          <p className="min-w-0 truncate font-semibold" data-testid="current-organization">
            <bdi>{organization.tradeName ?? organization.legalName}</bdi>
          </p>
          <div className="ms-auto flex items-center gap-2">
            <NotificationBell />
            <LocaleSwitcher />
          </div>
        </header>
        <DeletionBanner />
        <EmailVerificationBanner />
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 py-6 focus:outline-none md:pe-6 md:ps-3"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
