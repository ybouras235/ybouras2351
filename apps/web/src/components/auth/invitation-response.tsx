'use client';

import type { InvitationPreviewDto, MeResponse } from '@financepilot/contracts';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Link, useRouter } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useHashToken } from '@/lib/use-hash-token';

const STORAGE_KEY = 'fp_invitation_token';

type State =
  | { kind: 'loading' }
  | { kind: 'invalid'; message: string }
  | { kind: 'ready'; preview: InvitationPreviewDto; me: MeResponse | null }
  | { kind: 'declined' };

export function InvitationResponse() {
  const t = useTranslations('invitation');
  const tRoles = useTranslations('roles');
  const router = useRouter();
  const errorMessage = useApiErrorMessage();
  // Le jeton est conservé le temps de la session de l'onglet, pour survivre à une connexion.
  const token = useHashToken(STORAGE_KEY);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const [actionError, setActionError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!token) return;
    Promise.all([
      apiFetch<InvitationPreviewDto>('/invitations/preview', { method: 'POST', body: { token } }),
      apiFetch<MeResponse>('/auth/me').catch(() => null),
    ]).then(
      ([preview, me]) => {
        setState({ kind: 'ready', preview, me });
      },
      (error: unknown) => {
        sessionStorage.removeItem(STORAGE_KEY);
        setState({ kind: 'invalid', message: errorMessage(error) });
      },
    );
  }, [token, errorMessage]);

  if (token === null) return <Alert variant="error">{t('missingToken')}</Alert>;
  if (state.kind === 'loading') return <p role="status">{t('loading')}</p>;
  if (state.kind === 'invalid') return <Alert variant="error">{state.message}</Alert>;
  if (state.kind === 'declined') return <Alert variant="info">{t('declined')}</Alert>;

  const { preview, me } = state;
  const respond = async (action: 'accept' | 'decline') => {
    setPending(true);
    setActionError(null);
    try {
      if (action === 'accept') {
        const { organizationId } = await apiFetch<{ organizationId: string }>(
          '/invitations/accept',
          {
            method: 'POST',
            body: { token },
          },
        );
        sessionStorage.removeItem(STORAGE_KEY);
        router.replace(`/o/${organizationId}/dashboard`);
        router.refresh();
      } else {
        await apiFetch('/invitations/decline', { method: 'POST', body: { token } });
        sessionStorage.removeItem(STORAGE_KEY);
        setState({ kind: 'declined' });
      }
    } catch (error) {
      setActionError(errorMessage(error));
      setPending(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p data-testid="invitation-summary">
        {t('summary', {
          inviter: preview.invitedBy ?? '—',
          organization: preview.organizationName,
          role: tRoles(preview.role),
        })}
      </p>
      <p className="text-sm text-muted-foreground">{t('forEmail', { email: preview.email })}</p>
      {actionError ? <Alert variant="error">{actionError}</Alert> : null}

      {me ? (
        <>
          <p className="text-sm text-muted-foreground">
            {t('loggedInAs', { email: me.user.email })}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button disabled={pending} onClick={() => void respond('accept')}>
              {t('accept')}
            </Button>
            <Button variant="outline" disabled={pending} onClick={() => void respond('decline')}>
              {t('decline')}
            </Button>
          </div>
        </>
      ) : (
        <>
          <Alert variant="info">{t('signInToAccept')}</Alert>
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link href={`/login?next=${encodeURIComponent('/invitation')}`}>{t('signIn')}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link href={`/register?next=${encodeURIComponent('/invitation')}`}>
                {t('createAccount')}
              </Link>
            </Button>
            <Button variant="ghost" disabled={pending} onClick={() => void respond('decline')}>
              {t('decline')}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
