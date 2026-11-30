'use client';

import { PASSWORD_MIN_LENGTH, passwordSchema } from '@financepilot/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Link } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useHashToken } from '@/lib/use-hash-token';

export function ResetPasswordForm() {
  const t = useTranslations('auth');
  const token = useHashToken();
  const errorMessage = useApiErrorMessage();
  const [state, setState] = useState<{ done: boolean; error: string | null }>({
    done: false,
    error: null,
  });
  const schema = useMemo(
    () =>
      z
        .object({ password: passwordSchema, confirm: z.string() })
        .refine((v) => v.password === v.confirm, {
          path: ['confirm'],
          error: t('passwordMismatch'),
        }),
    [t],
  );
  const form = useForm<z.input<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { password: '', confirm: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ password }) => {
    try {
      await apiFetch('/auth/password/reset', { method: 'POST', body: { token, password } });
      setState({ done: true, error: null });
    } catch (caught) {
      setState({ done: false, error: errorMessage(caught) });
    }
  });

  if (token === undefined) return null;
  if (token === null) return <Alert variant="error">{t('missingToken')}</Alert>;
  if (state.done) {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="success">{t('resetDone')}</Alert>
        <Button asChild>
          <Link href="/login">{t('backToLogin')}</Link>
        </Button>
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-4">
      {state.error ? <Alert variant="error">{state.error}</Alert> : null}
      <FormField
        label={t('newPassword')}
        error={errors.password?.message}
        description={t('passwordHint', { min: PASSWORD_MIN_LENGTH })}
      >
        <Input type="password" autoComplete="new-password" {...form.register('password')} />
      </FormField>
      <FormField label={t('confirmPassword')} error={errors.confirm?.message}>
        <Input type="password" autoComplete="new-password" {...form.register('confirm')} />
      </FormField>
      <Button type="submit" disabled={isSubmitting}>
        {t('resetSubmit')}
      </Button>
    </form>
  );
}
