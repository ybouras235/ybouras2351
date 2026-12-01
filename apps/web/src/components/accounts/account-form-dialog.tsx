'use client';

import {
  FINANCIAL_ACCOUNT_TYPES,
  type FinancialAccountDto,
  ISO_4217_CURRENCIES,
} from '@financepilot/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { apiFetch } from '@/lib/api/client';
import { CURRENCY_OPTIONS, todayLocal } from '@/lib/currency-options';
import { parseUserAmount } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';

interface AccountFormDialogProps {
  organizationId: string;
  /** Compte à modifier ; absent pour une création. */
  account?: FinancialAccountDto | undefined;
  defaultCurrency: string;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function AccountFormDialog({
  organizationId,
  account,
  defaultCurrency,
  open,
  onClose,
  onSaved,
}: AccountFormDialogProps) {
  const t = useTranslations('accounts');
  const tTypes = useTranslations('accountTypes');
  const errorMessage = useApiErrorMessage();
  const [error, setError] = useState<string | null>(null);

  const schema = useMemo(
    () =>
      z.object({
        name: z.string().trim().min(1).max(100),
        type: z.enum(FINANCIAL_ACCOUNT_TYPES),
        institution: z.string().trim().max(120),
        currency: z.enum(ISO_4217_CURRENCIES),
        openingBalance: z
          .string()
          .refine((value) => parseUserAmount(value) !== null, { error: t('invalidAmount') }),
        openingBalanceDate: z.iso.date(),
        isActive: z.boolean(),
      }),
    [t],
  );
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    values: {
      name: account?.name ?? '',
      type: account?.type ?? 'BANK',
      institution: account?.institution ?? '',
      currency: (account?.currency ?? defaultCurrency) as Values['currency'],
      openingBalance: account?.openingBalance ?? '0',
      openingBalanceDate: account?.openingBalanceDate ?? todayLocal(),
      isActive: account?.isActive ?? true,
    },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const body = { ...values, openingBalance: parseUserAmount(values.openingBalance) };
    try {
      await apiFetch(
        account
          ? `/orgs/${organizationId}/accounts/${account.id}`
          : `/orgs/${organizationId}/accounts`,
        {
          method: account ? 'PATCH' : 'POST',
          body,
        },
      );
      onSaved();
      onClose();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  });

  return (
    <Dialog
      open={open}
      onClose={() => {
        setError(null);
        onClose();
      }}
      title={account ? t('editTitle') : t('createTitle')}
      description={t('formDescription')}
    >
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
        {error ? <Alert variant="error">{error}</Alert> : null}
        <FormField label={t('name')} error={errors.name?.message}>
          <Input {...form.register('name')} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t('type')} error={errors.type?.message}>
            <Select {...form.register('type')}>
              {FINANCIAL_ACCOUNT_TYPES.map((type) => (
                <option key={type} value={type}>
                  {tTypes(type)}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label={t('currency')} error={errors.currency?.message}>
            <Select {...form.register('currency')}>
              {CURRENCY_OPTIONS.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </Select>
          </FormField>
        </div>
        <FormField
          label={t('institution')}
          description={t('optional')}
          error={errors.institution?.message}
        >
          <Input {...form.register('institution')} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label={t('openingBalance')}
            description={t('openingBalanceHint')}
            error={errors.openingBalance?.message}
          >
            <Input
              inputMode="decimal"
              autoComplete="off"
              className="tabular-nums"
              {...form.register('openingBalance')}
            />
          </FormField>
          <FormField label={t('openingBalanceDate')} error={errors.openingBalanceDate?.message}>
            <Input type="date" {...form.register('openingBalanceDate')} />
          </FormField>
        </div>
        {account ? (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-[var(--primary)]"
              {...form.register('isActive')}
            />
            {t('active')}
          </label>
        ) : null}
        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {account ? t('save') : t('create')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
