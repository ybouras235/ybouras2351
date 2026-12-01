import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { BudgetDetail } from '@/components/budgets/budget-detail';
import { Link } from '@/i18n/navigation';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('nav'))('budgets') };
}

export default async function BudgetPage({
  params,
}: {
  params: Promise<{ orgId: string; budgetId: string }>;
}) {
  const { orgId, budgetId } = await params;
  const t = await getTranslations('budgets');
  return (
    <>
      <Link
        href={`/o/${orgId}/budgets`}
        className="mb-4 inline-block text-sm text-muted-foreground hover:underline"
      >
        ← {t('backToList')}
      </Link>
      <BudgetDetail budgetId={budgetId} />
    </>
  );
}
