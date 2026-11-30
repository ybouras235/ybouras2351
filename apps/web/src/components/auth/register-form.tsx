'use client';

import { PASSWORD_MIN_LENGTH, type RegisterInput, registerSchema } from '@financepilot/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useRouter } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { ApiError } from '@/lib/api/errors';
import { useApiErrorMessage } from '@/lib/use-api-error';

export function RegisterForm({ redirectTo = '/' }: { redirectTo?: string }) {
  const t = useTranslations('auth');
  const locale = useLocale() as RegisterInput['locale'];
  const router = useRouter();
  const errorMessage = useApiErrorMessage();
  const [error, setError] = useState<string | null>(null);
  const [checkEmail, setCheckEmail] = useState(false);
  const form = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    defaultValues: { fullName: '', email: '', password: '', locale },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      await apiFetch('/auth/register', { method: 'POST', body: { ...values, locale } });
      // La réponse ne dit pas si le compte existait déjà : on tente la connexion.
      try {
        await apiFetch('/auth/login', {
          method: 'POST',
          body: { email: values.email, password: values.password },
        });
        router.replace(redirectTo);
        router.refresh();
      } catch (loginError) {
        if (loginError instanceof ApiError && loginError.status === 401) setCheckEmail(true);
        else throw loginError;
      }
    } catch (caught) {
      setError(errorMessage(caught));
    }
  });

  if (checkEmail) return <Alert variant="info">{t('checkEmail')}</Alert>;

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-4">
      {error ? <Alert variant="error">{error}</Alert> : null}
      <FormField label={t('fullName')} error={errors.fullName?.message}>
        <Input autoComplete="name" {...form.register('fullName')} />
      </FormField>
      <FormField label={t('email')} error={errors.email?.message}>
        <Input type="email" autoComplete="email" {...form.register('email')} />
      </FormField>
      <FormField
        label={t('password')}
        error={errors.password?.message}
        description={t('passwordHint', { min: PASSWORD_MIN_LENGTH })}
      >
        <Input type="password" autoComplete="new-password" {...form.register('password')} />
      </FormField>
      <Button type="submit" disabled={isSubmitting}>
        {t('submitRegister')}
      </Button>
    </form>
  );
}
