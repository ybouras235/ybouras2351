import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { TreasuryPanel } from '@/components/accounts/treasury-panel';
import { ForecastPanel } from '@/components/forecast/forecast-panel';
import { PageHeader } from '@/components/page-header';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('nav');
  return { title: t('treasury') };
}

export default async function TreasuryPage() {
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t('nav.treasury')} description={t('sections.treasury')} />
      <div className="flex flex-col gap-6">
        <TreasuryPanel />
        <ForecastPanel />
      </div>
    </>
  );
}
