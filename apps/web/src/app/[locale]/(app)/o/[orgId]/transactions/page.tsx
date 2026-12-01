import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { PageHeader } from '@/components/page-header';
import { TransactionsPanel } from '@/components/transactions/transactions-panel';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('nav'))('transactions') };
}

export default async function TransactionsPage() {
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t('nav.transactions')} description={t('sections.transactions')} />
      {/* useSearchParams (filtres dans l'URL) exige une frontière Suspense. */}
      <Suspense>
        <TransactionsPanel />
      </Suspense>
    </>
  );
}
