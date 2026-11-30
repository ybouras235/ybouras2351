'use client';

import { useTranslations } from 'next-intl';
import { useRouter } from '@/i18n/navigation';
import { useOrganization, useSession } from './session-context';

const NEW_ORGANIZATION = '__new__';

/** Bascule entre les organisations de l'utilisateur, ou en crée une nouvelle. */
export function OrganizationSwitcher() {
  const t = useTranslations('shell');
  const router = useRouter();
  const { memberships } = useSession();
  const organization = useOrganization();

  return (
    <label className="block">
      <span className="sr-only">{t('switchOrganization')}</span>
      <select
        className="w-full truncate rounded-md border border-sidebar-active bg-sidebar-active px-2 py-1.5 text-sm text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-foreground"
        value={organization.id}
        onChange={(event) => {
          const value = event.target.value;
          router.push(value === NEW_ORGANIZATION ? '/onboarding' : `/o/${value}/dashboard`);
        }}
      >
        {memberships.map((m) => (
          <option key={m.organizationId} value={m.organizationId}>
            {m.organizationName}
          </option>
        ))}
        <option value={NEW_ORGANIZATION}>{t('newOrganization')}</option>
      </select>
    </label>
  );
}
