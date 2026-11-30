import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AuthCard } from '@/components/auth/auth-card';
import { InvitationResponse } from '@/components/auth/invitation-response';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('invitation'))('title') };
}

export default async function InvitationPage() {
  const t = await getTranslations('invitation');
  return (
    <AuthCard title={t('title')}>
      <InvitationResponse />
    </AuthCard>
  );
}
