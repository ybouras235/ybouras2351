import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { PageHeader } from '@/components/page-header';
import { StatusPanel } from '@/components/status-panel';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('status');
  return { title: t('title') };
}

/** Page publique d'état du système (accessible sans connexion, pour l'exploitation). */
export default async function StatusPage() {
  const t = await getTranslations('status');
  return (
    <main id="main-content" className="mx-auto max-w-2xl px-4 py-10">
      <div className="mb-6 flex justify-end">
        <LocaleSwitcher />
      </div>
      <PageHeader title={t('title')} description={t('description')} />
      <StatusPanel />
    </main>
  );
}
