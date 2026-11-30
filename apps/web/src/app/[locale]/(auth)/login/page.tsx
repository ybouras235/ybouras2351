import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { AuthCard } from '@/components/auth/auth-card';
import { LoginForm } from '@/components/auth/login-form';
import { Link } from '@/i18n/navigation';
import { safeRedirect } from '@/lib/safe-redirect';

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations('auth'))('loginTitle') };
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const t = await getTranslations('auth');
  const { next } = await searchParams;
  return (
    <AuthCard
      title={t('loginTitle')}
      description={t('loginSubtitle')}
      footer={
        <>
          {t('noAccount')}{' '}
          <Link
            href={next ? `/register?next=${encodeURIComponent(next)}` : '/register'}
            className="font-medium text-primary hover:underline"
          >
            {t('createAccount')}
          </Link>
        </>
      }
    >
      <LoginForm redirectTo={safeRedirect(next)} />
    </AuthCard>
  );
}
