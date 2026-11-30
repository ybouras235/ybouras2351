'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useHashToken } from '@/lib/use-hash-token';

export function VerifyEmail() {
  const t = useTranslations('auth');
  const token = useHashToken();
  const errorMessage = useApiErrorMessage();
  const [result, setResult] = useState<{ ok: true } | { ok: false; message: string } | null>(null);

  useEffect(() => {
    if (!token) return;
    apiFetch('/auth/verify-email', { method: 'POST', body: { token } }).then(
      () => {
        setResult({ ok: true });
      },
      (error: unknown) => {
        setResult({ ok: false, message: errorMessage(error) });
      },
    );
  }, [token, errorMessage]);

  if (token === null) return <Alert variant="error">{t('missingToken')}</Alert>;
  if (!result) return <p role="status">{t('verifying')}</p>;
  return (
    <div className="flex flex-col gap-4">
      <Alert variant={result.ok ? 'success' : 'error'}>
        {result.ok ? t('verifySuccess') : result.message}
      </Alert>
      <Button asChild>
        <Link href="/">{t('continue')}</Link>
      </Button>
    </div>
  );
}
