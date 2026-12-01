import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { CategoriesPanel } from '@/components/categories/categories-panel';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('settings'))('categoriesTab') };
}

export default function CategoriesPage() {
  return <CategoriesPanel />;
}
