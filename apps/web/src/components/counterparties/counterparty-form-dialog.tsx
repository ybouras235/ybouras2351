'use client';

import { type CounterpartyDto, type CounterpartyKind } from '@financepilot/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { apiFetch } from '@/lib/api/client';
import { useApiErrorMessage } from '@/lib/use-api-error';

interface CounterpartyFormDialogProps {
  organizationId: string;
  kind: CounterpartyKind;
  counterparty?: CounterpartyDto | undefined;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function CounterpartyFormDialog({
  organizationId,
  kind,
  counterparty,
  open,
  onClose,
  onSaved,
}: CounterpartyFormDialogProps) {
  const t = useTranslations('counterparties');
  const tKind = useTranslations(`counterparties.${kind}`);
  const errorMessage = useApiErrorMessage();
  const [error, setError] = useState<string | null>(null);

  const schema = useMemo(
    () =>
      z.object({
        name: z
          .string()
          .trim()
          .min(1, { error: t('required') })
          .max(200),
        contactName: z.string().trim().max(120),
        email: z.union([z.literal(''), z.email({ error: t('invalidEmail') })]),
        phone: z.string().trim().max(30),
        taxId: z.string().trim().max(50),
        paymentTermsDays: z
          .string()
          .regex(/^(\d{1,3})?$/, { error: t('invalidTerms') })
          .refine((value) => value === '' || Number(value) <= 365, { error: t('invalidTerms') }),
        address: z.string().trim().max(500),
        notes: z.string().trim().max(2000),
      }),
    [t],
  );
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    values: {
      name: counterparty?.name ?? '',
      contactName: counterparty?.contactName ?? '',
      email: counterparty?.email ?? '',
      phone: counterparty?.phone ?? '',
      taxId: counterparty?.taxId ?? '',
      paymentTermsDays:
        counterparty?.paymentTermsDays === undefined || counterparty.paymentTermsDays === null
          ? ''
          : String(counterparty.paymentTermsDays),
      address: counterparty?.address ?? '',
      notes: counterparty?.notes ?? '',
    },
  });
  const { errors, isSubmitting } = form.formState;

  const close = () => {
    setError(null);
    onClose();
  };

  const submit = async (values: Values) => {
    setError(null);
    const body = {
      ...values,
      paymentTermsDays: values.paymentTermsDays === '' ? null : Number(values.paymentTermsDays),
    };
    try {
      if (counterparty) {
        await apiFetch(`/orgs/${organizationId}/counterparties/${counterparty.id}`, {
          method: 'PATCH',
          body,
        });
      } else {
        await apiFetch(`/orgs/${organizationId}/counterparties`, {
          method: 'POST',
          body: { ...body, kind },
        });
      }
      onSaved();
      close();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title={counterparty ? tKind('editTitle') : tKind('createTitle')}
      className="w-[min(36rem,calc(100vw-2rem))]"
    >
      <form
        noValidate
        onSubmit={(event) => void form.handleSubmit(submit)(event)}
        className="flex flex-col gap-4"
      >
        {error ? <Alert variant="error">{error}</Alert> : null}
        <FormField label={t('name')} error={errors.name?.message}>
          <Input autoComplete="organization" {...form.register('name')} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t('contactName')} description={t('optional')}>
            <Input autoComplete="name" {...form.register('contactName')} />
          </FormField>
          <FormField label={t('email')} description={t('optional')} error={errors.email?.message}>
            <Input type="email" autoComplete="email" {...form.register('email')} />
          </FormField>
          <FormField label={t('phone')} description={t('optional')}>
            <Input type="tel" autoComplete="tel" {...form.register('phone')} />
          </FormField>
          <FormField label={t('taxId')} description={t('taxIdHint')}>
            <Input autoComplete="off" {...form.register('taxId')} />
          </FormField>
          <FormField
            label={t('paymentTerms')}
            description={t('paymentTermsHint')}
            error={errors.paymentTermsDays?.message}
          >
            <Input inputMode="numeric" {...form.register('paymentTermsDays')} />
          </FormField>
        </div>
        <FormField label={t('address')} description={t('optional')}>
          <Input autoComplete="street-address" {...form.register('address')} />
        </FormField>
        <FormField label={t('notes')} description={t('optional')}>
          <Input autoComplete="off" {...form.register('notes')} />
        </FormField>
        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={close}>
            {t('back')}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {t('save')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
