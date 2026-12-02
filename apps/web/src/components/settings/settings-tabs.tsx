'use client';

import { Permission } from '@financepilot/contracts';
import { useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { cn } from '@/lib/utils';
import { useCan, useOrganization } from '../session-context';

export function SettingsTabs() {
  const t = useTranslations('settings');
  const pathname = usePathname();
  const { id } = useOrganization();
  const canReadAudit = useCan(Permission.AUDIT_READ);
  const tabs = [
    { href: `/o/${id}/settings`, label: t('organizationTab') },
    { href: `/o/${id}/settings/members`, label: t('membersTab') },
    { href: `/o/${id}/settings/categories`, label: t('categoriesTab') },
    { href: `/o/${id}/settings/currencies`, label: t('currenciesTab') },
    ...(canReadAudit ? [{ href: `/o/${id}/settings/audit`, label: t('auditTab') }] : []),
    { href: `/o/${id}/settings/data`, label: t('dataTab') },
  ];

  return (
    <nav aria-label={t('tabsLabel')} className="mb-6 border-b">
      <ul className="-mb-px flex gap-4 overflow-x-auto">
        {tabs.map((tab) => {
          const active = pathname === tab.href;
          return (
            <li key={tab.href}>
              <Link
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-block whitespace-nowrap border-b-2 px-1 pb-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active
                    ? 'border-primary font-medium text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {tab.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
