'use client';

import { Permission } from '@financepilot/contracts';
import { useFormatter, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { useCan, useOrganization } from './session-context';

/** Rappel permanent pendant le délai de grâce d'une suppression programmée. */
export function DeletionBanner() {
  const t = useTranslations('organizationData');
  const format = useFormatter();
  const organization = useOrganization();
  const canDelete = useCan(Permission.ORG_DELETE);
  if (!organization.deletionScheduledFor) return null;
  const date = format.dateTime(new Date(organization.deletionScheduledFor), { dateStyle: 'long' });

  return (
    <div
      role="status"
      data-testid="deletion-banner"
      className="flex flex-wrap items-center gap-3 border-b bg-danger-soft px-4 py-2 text-sm text-danger lg:px-8"
    >
      <span className="font-medium">{t('banner', { date })}</span>
      {canDelete ? (
        <Link
          href={`/o/${organization.id}/settings/data`}
          className="underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {t('bannerLink')}
        </Link>
      ) : null}
    </div>
  );
}
