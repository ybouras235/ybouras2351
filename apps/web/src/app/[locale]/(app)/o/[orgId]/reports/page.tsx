import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { PageHeader } from '@/components/page-header';
import { ReportsPanel } from '@/components/reports/reports-panel';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('nav'))('reports') };
}

export default async function ReportsPage() {
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t('nav.reports')} description={t('sections.reports')} />
      {/* useSearchParams (rapport et période dans l'URL) exige une frontière Suspense. */}
      <Suspense>
        <ReportsPanel />
      </Suspense>
    </>
  );
}
