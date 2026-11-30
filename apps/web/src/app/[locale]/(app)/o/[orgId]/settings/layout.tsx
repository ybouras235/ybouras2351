import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';
import { PageHeader } from '@/components/page-header';
import { SettingsTabs } from '@/components/settings/settings-tabs';

export default async function SettingsLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t('nav.settings')} description={t('sections.settings')} />
      <SettingsTabs />
      {children}
    </>
  );
}
