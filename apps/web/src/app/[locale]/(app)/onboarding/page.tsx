'use client';

import { useTranslations } from 'next-intl';
import { EmailVerificationBanner } from '@/components/email-verification-banner';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { CreateOrganizationForm } from '@/components/organizations/create-organization-form';
import { useSession } from '@/components/session-context';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { UserMenu } from '@/components/user-menu';

/** Assistant de première configuration : création de l'organisation (§4.1). */
export default function OnboardingPage() {
  const t = useTranslations('onboarding');
  const { user } = useSession();

  return (
    <div className="min-h-dvh bg-background">
      <header className="flex items-center justify-end gap-2 px-4 py-3 sm:px-8">
        <LocaleSwitcher />
        <UserMenu />
      </header>
      <EmailVerificationBanner />
      <main id="main-content" className="mx-auto max-w-xl px-4 py-8">
        <Card className="p-6 sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('subtitle')}</p>
          {!user.emailVerified ? (
            <Alert variant="info" className="mt-4">
              {t('verifyFirst')}
            </Alert>
          ) : null}
          <div className="mt-6">
            <CreateOrganizationForm disabled={!user.emailVerified} />
          </div>
        </Card>
      </main>
    </div>
  );
}
