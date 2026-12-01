'use client';

import { useTranslations } from 'next-intl';
import { MAIN_NAVIGATION } from '@/lib/navigation-items';
import { cn } from '@/lib/utils';
import { useSidebar } from './sidebar-context';
import { SidebarFooter } from './sidebar-footer';
import { SidebarHeader } from './sidebar-header';
import { SidebarNavigation } from './sidebar-navigation';
import { SidebarProjects } from './sidebar-projects';
import { SidebarSection } from './sidebar-section';

/**
 * Sidebar flottante : verre dépoli sur dégradé bleu, coins très arrondis.
 * - desktop (≥ 768 px) : fixe, compacte ou étendue (largeur pilotée par .fp-shell en CSS) ;
 * - mobile : tiroir qui glisse depuis le bord de départ (gauche, ou droite en arabe).
 */
export function Sidebar() {
  const t = useTranslations();
  const { isDesktop, mobileOpen, setMobileOpen } = useSidebar();
  const close = isDesktop
    ? undefined
    : () => {
        setMobileOpen(false);
      };

  return (
    <aside
      id="sidebar"
      aria-label={t('sidebar.label')}
      data-mobile-open={mobileOpen}
      className={cn(
        'fp-sidebar fixed inset-y-3 start-3 z-40 flex flex-col overflow-hidden rounded-[1.75rem] text-sidebar-foreground',
        'max-md:w-[min(18rem,calc(100vw-1.5rem))]',
        // Tiroir fermé (mobile uniquement) : hors écran et invisible, donc hors du parcours clavier.
        !mobileOpen &&
          'max-md:invisible max-md:ltr:-translate-x-[calc(100%+1.5rem)] max-md:rtl:translate-x-[calc(100%+1.5rem)]',
      )}
    >
      <SidebarHeader />
      <div className="mt-4 flex-1 overflow-y-auto overflow-x-hidden px-3 pb-3 [scrollbar-width:thin] [scrollbar-color:rgb(255_255_255/0.2)_transparent]">
        <SidebarSection title={t('sidebar.menu')}>
          <SidebarNavigation items={MAIN_NAVIGATION} label={t('nav.label')} onNavigate={close} />
        </SidebarSection>
        <SidebarProjects onNavigate={close} />
      </div>
      <SidebarFooter onNavigate={close} />
    </aside>
  );
}
