import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AgedBalancePanel } from '@/components/aged-balance/aged-balance-panel';
import { PageHeader } from '@/components/page-header';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('nav'))('receivables') };
}

export default async function Page() {
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t('nav.receivables')} description={t('sections.receivables')} />
      <AgedBalancePanel kind="INVOICE" />
    </>
  );
}
