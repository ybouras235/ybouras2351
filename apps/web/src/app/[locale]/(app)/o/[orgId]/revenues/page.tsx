import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { DocumentsPanel } from '@/components/documents/documents-panel';
import { PageHeader } from '@/components/page-header';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('nav'))('revenues') };
}

export default async function Page() {
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t('nav.revenues')} description={t('sections.revenues')} />
      {/* useSearchParams (filtres dans l'URL) exige une frontière Suspense. */}
      <Suspense>
        <DocumentsPanel kind="INVOICE" />
      </Suspense>
    </>
  );
}
