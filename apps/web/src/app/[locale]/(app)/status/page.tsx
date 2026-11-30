import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { PageHeader } from '@/components/page-header';
import { StatusPanel } from '@/components/status-panel';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('status');
  return { title: t('title') };
}

export default async function StatusPage() {
  const t = await getTranslations('status');
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <StatusPanel />
    </>
  );
}
