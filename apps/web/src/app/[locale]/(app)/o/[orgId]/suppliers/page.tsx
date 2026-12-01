import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { CounterpartiesPanel } from '@/components/counterparties/counterparties-panel';
import { PageHeader } from '@/components/page-header';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('nav'))('suppliers') };
}

export default async function Page() {
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t('nav.suppliers')} description={t('sections.suppliers')} />
      {/* useSearchParams (filtres dans l'URL) exige une frontière Suspense. */}
      <Suspense>
        <CounterpartiesPanel kind="SUPPLIER" />
      </Suspense>
    </>
  );
}
