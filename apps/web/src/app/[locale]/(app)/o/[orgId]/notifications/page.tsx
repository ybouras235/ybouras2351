import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { NotificationsPanel } from '@/components/notifications/notifications-panel';
import { PageHeader } from '@/components/page-header';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('notifications'))('title') };
}

export default async function NotificationsPage() {
  const t = await getTranslations('notifications');
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <NotificationsPanel />
    </>
  );
}
