import type { ReactNode } from 'react';
import { LocaleSwitcher } from '@/components/locale-switcher';
import { getTranslations } from 'next-intl/server';

/** Mise en page des écrans publics (connexion, inscription, liens reçus par email). */
export default async function AuthLayout({ children }: { children: ReactNode }) {
  const t = await getTranslations('common');
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex items-center justify-between px-4 py-4 sm:px-8">
        <div>
          <p className="text-lg font-semibold">{t('appName')}</p>
          <p className="text-xs text-muted-foreground">{t('tagline')}</p>
        </div>
        <LocaleSwitcher />
      </header>
      <main
        id="main-content"
        className="flex flex-1 items-start justify-center px-4 pb-12 pt-6 sm:pt-16"
      >
        <div className="w-full max-w-md">{children}</div>
      </main>
    </div>
  );
}
