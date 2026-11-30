'use client';

import { LogOut } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { useRouter } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { useSession } from './session-context';

export function UserMenu() {
  const t = useTranslations('shell');
  const router = useRouter();
  const { user } = useSession();
  const [pending, setPending] = useState(false);

  return (
    <div className="flex items-center gap-2">
      <span
        className="hidden max-w-40 truncate text-sm text-muted-foreground sm:inline"
        data-testid="current-user"
      >
        <bdi>{user.fullName}</bdi>
      </span>
      <Button
        variant="ghost"
        size="sm"
        disabled={pending}
        onClick={() => {
          setPending(true);
          void apiFetch('/auth/logout', { method: 'POST' })
            .catch(() => undefined)
            .finally(() => {
              router.replace('/login');
              router.refresh();
            });
        }}
      >
        <LogOut aria-hidden="true" />
        <span>{t('logout')}</span>
      </Button>
    </div>
  );
}
