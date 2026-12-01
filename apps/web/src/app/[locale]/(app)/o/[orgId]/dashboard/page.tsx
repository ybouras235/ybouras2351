import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { DashboardPanel } from '@/components/dashboard/dashboard-panel';
import { PageHeader } from '@/components/page-header';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('nav'))('dashboard') };
}

export default async function DashboardPage() {
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t('nav.dashboard')} description={t('sections.dashboard')} />
      {/* useSearchParams (période dans l'URL) exige une frontière Suspense. */}
      <Suspense>
        <DashboardPanel />
      </Suspense>
    </>
  );
}
