import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { BudgetsPanel } from '@/components/budgets/budgets-panel';
import { PageHeader } from '@/components/page-header';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('nav'))('budgets') };
}

export default async function BudgetsPage() {
  const t = await getTranslations();
  return (
    <>
      <PageHeader title={t('nav.budgets')} description={t('sections.budgets')} />
      <BudgetsPanel />
    </>
  );
}
