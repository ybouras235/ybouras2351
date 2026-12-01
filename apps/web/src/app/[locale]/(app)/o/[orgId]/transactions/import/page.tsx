import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { ImportWizard } from '@/components/imports/import-wizard';
import { PageHeader } from '@/components/page-header';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('imports'))('title') };
}

export default async function ImportPage() {
  const t = await getTranslations('imports');
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <Suspense>
        <ImportWizard />
      </Suspense>
    </>
  );
}
