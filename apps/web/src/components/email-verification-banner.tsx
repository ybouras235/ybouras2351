'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { apiFetch } from '@/lib/api/client';
import { useSession } from './session-context';

/** Rappelle à l'utilisateur de confirmer son adresse email, avec renvoi du lien. */
export function EmailVerificationBanner() {
  const t = useTranslations('verificationBanner');
  const { user } = useSession();
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');
  if (user.emailVerified) return null;

  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 border-b bg-warning-soft px-4 py-2 text-sm text-warning lg:px-8"
    >
      <span className="font-medium">{t('message', { email: user.email })}</span>
      {state === 'sent' ? (
        <span>{t('sent')}</span>
      ) : (
        <Button
          variant="outline"
          size="sm"
          disabled={state === 'sending'}
          onClick={() => {
            setState('sending');
            apiFetch('/auth/verify-email/resend', { method: 'POST' }).then(
              () => {
                setState('sent');
              },
              () => {
                setState('error');
              },
            );
          }}
        >
          {t('resend')}
        </Button>
      )}
      {state === 'error' ? <span>{t('error')}</span> : null}
    </div>
  );
}
