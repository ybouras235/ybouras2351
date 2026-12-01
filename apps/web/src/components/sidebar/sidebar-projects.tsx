'use client';

import { Check, Plus } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { workspaceColor } from '@/lib/navigation-items';
import { cn } from '@/lib/utils';
import { useOrganization, useSession } from '../session-context';
import { SidebarTooltip } from './sidebar-tooltip';
import { SidebarSection } from './sidebar-section';
import { sidebarItemClass } from './sidebar-navigation-item';

/**
 * Espaces de travail : les organisations de l'utilisateur (données réelles de /auth/me).
 * Remplace la liste de « projets » des maquettes.
 */
export function SidebarProjects({ onNavigate }: { onNavigate?: (() => void) | undefined }) {
  const t = useTranslations('sidebar');
  const { memberships } = useSession();
  const current = useOrganization();

  return (
    <SidebarSection title={t('workspaces')}>
      <nav aria-label={t('workspaces')}>
        <ul className="flex flex-col gap-1">
          {memberships.map((membership) => {
            const isCurrent = membership.organizationId === current.id;
            return (
              <li key={membership.organizationId}>
                <SidebarTooltip label={membership.organizationName}>
                  <Link
                    href={`/o/${membership.organizationId}/dashboard`}
                    onClick={onNavigate}
                    aria-label={membership.organizationName}
                    aria-current={isCurrent ? 'true' : undefined}
                    className={cn(
                      sidebarItemClass,
                      isCurrent
                        ? 'bg-white/10 text-white'
                        : 'text-sidebar-muted hover:bg-[var(--sidebar-hover)] hover:text-white',
                    )}
                  >
                    <span
                      className="flex size-5 shrink-0 items-center justify-center"
                      aria-hidden="true"
                    >
                      <span
                        className={cn('size-2.5 rounded-full', isCurrent && 'ring-4 ring-white/15')}
                        style={{ backgroundColor: workspaceColor(membership.organizationId) }}
                      />
                    </span>
                    <bdi className="fp-sidebar-label min-w-0 flex-1 truncate">
                      {membership.organizationName}
                    </bdi>
                    {isCurrent ? (
                      <Check aria-hidden="true" className="fp-sidebar-label size-4 shrink-0" />
                    ) : null}
                  </Link>
                </SidebarTooltip>
              </li>
            );
          })}
          <li>
            <SidebarTooltip label={t('newWorkspace')}>
              <Link
                href="/onboarding"
                onClick={onNavigate}
                aria-label={t('newWorkspace')}
                className={cn(
                  sidebarItemClass,
                  'text-sidebar-muted hover:bg-[var(--sidebar-hover)] hover:text-white',
                )}
              >
                <Plus aria-hidden="true" className="size-5 shrink-0" strokeWidth={1.75} />
                <span className="fp-sidebar-label truncate">{t('newWorkspace')}</span>
              </Link>
            </SidebarTooltip>
          </li>
        </ul>
      </nav>
    </SidebarSection>
  );
}
