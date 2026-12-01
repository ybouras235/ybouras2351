'use client';

import { LogOut } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import { useLogout } from '@/lib/use-logout';
import { useSession } from './session-context';

/** Menu utilisateur compact, pour les écrans hors espace d'organisation (ex. onboarding). */
export function UserMenu() {
  const t = useTranslations('shell');
  const { user } = useSession();
  const { logout, pending } = useLogout();

  return (
    <div className="flex items-center gap-2">
      <span
        className="hidden max-w-40 truncate text-sm text-muted-foreground sm:inline"
        data-testid="current-user"
      >
        <bdi>{user.fullName}</bdi>
      </span>
      <Button variant="ghost" size="sm" disabled={pending} onClick={logout}>
        <LogOut aria-hidden="true" />
        <span>{t('logout')}</span>
      </Button>
    </div>
  );
}
