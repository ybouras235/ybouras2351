import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { CounterpartiesPanel } from '@/components/counterparties/counterparties-panel';
import { PageHeader } from '@/components/page-header';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('nav'))('customers') };
}

export default async function Page() {
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t('nav.customers')} description={t('sections.customers')} />
      {/* useSearchParams (filtres dans l'URL) exige une frontière Suspense. */}
      <Suspense>
        <CounterpartiesPanel kind="CUSTOMER" />
      </Suspense>
    </>
  );
}
