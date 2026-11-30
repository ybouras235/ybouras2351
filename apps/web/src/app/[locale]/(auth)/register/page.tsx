import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AuthCard } from '@/components/auth/auth-card';
import { RegisterForm } from '@/components/auth/register-form';
import { Link } from '@/i18n/navigation';
import { safeRedirect } from '@/lib/safe-redirect';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('auth'))('registerTitle') };
}

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const t = await getTranslations('auth');
  const { next } = await searchParams;
  return (
    <AuthCard
      title={t('registerTitle')}
      description={t('registerSubtitle')}
      footer={
        <>
          {t('haveAccount')}{' '}
          <Link
            href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'}
            className="font-medium text-primary hover:underline"
          >
            {t('signIn')}
          </Link>
        </>
      }
    >
      <RegisterForm redirectTo={safeRedirect(next)} />
    </AuthCard>
  );
}
