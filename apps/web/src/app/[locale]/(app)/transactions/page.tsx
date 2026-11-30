import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { SectionPlaceholder } from '@/components/section-placeholder';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('nav');
  return { title: t('transactions') };
}

export default function Page() {
  return <SectionPlaceholder section="transactions" />;
}
