'use client';

import { type ForgotPasswordInput, forgotPasswordSchema } from '@financepilot/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiFetch } from '@/lib/api/client';
import { useApiErrorMessage } from '@/lib/use-api-error';

export function ForgotPasswordForm() {
  const t = useTranslations('auth');
  const errorMessage = useApiErrorMessage();
  const [state, setState] = useState<{ sent: boolean; error: string | null }>({
    sent: false,
    error: null,
  });
  const form = useForm<ForgotPasswordInput>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: '' },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await apiFetch('/auth/password/forgot', { method: 'POST', body: values });
      setState({ sent: true, error: null });
    } catch (caught) {
      setState({ sent: false, error: errorMessage(caught) });
    }
  });

  if (state.sent) return <Alert variant="success">{t('forgotSent')}</Alert>;

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-4">
      {state.error ? <Alert variant="error">{state.error}</Alert> : null}
      <FormField label={t('email')} error={form.formState.errors.email?.message}>
        <Input type="email" autoComplete="email" {...form.register('email')} />
      </FormField>
      <Button type="submit" disabled={form.formState.isSubmitting}>
        {t('forgotSubmit')}
      </Button>
    </form>
  );
}
