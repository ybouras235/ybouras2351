'use client';

import { type FinancialAccountDto, Permission } from '@financepilot/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/form-field';
import { useCan } from '@/components/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { apiFetch } from '@/lib/api/client';
import { todayLocal } from '@/lib/currency-options';
import { parseUserAmount } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';

const positive = (value: string) => {
  const parsed = parseUserAmount(value);
  return parsed !== null && !parsed.startsWith('-') && /[1-9]/.test(parsed);
};

export function TransferFormDialog({
  organizationId,
  accounts,
  open,
  onClose,
  onSaved,
}: {
  organizationId: string;
  accounts: readonly FinancialAccountDto[];
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const t = useTranslations('transactions');
  const errorMessage = useApiErrorMessage();
  const canValidate = useCan(Permission.TRANSACTIONS_VALIDATE);
  const [error, setError] = useState<string | null>(null);
  const active = accounts.filter((a) => a.isActive);

  const schema = useMemo(
    () =>
      z
        .object({
          fromAccountId: z.string().min(1),
          toAccountId: z.string().min(1),
          date: z.iso.date(),
          description: z.string().trim().min(1).max(255),
          amount: z.string().refine(positive, { error: t('invalidAmount') }),
          toAmount: z.string(),
          externalRef: z.string().trim().max(100),
          validate: z.boolean(),
        })
        .refine((v) => v.fromAccountId !== v.toAccountId, {
          path: ['toAccountId'],
          error: t('sameAccount'),
        }),
    [t],
  );
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    values: {
      fromAccountId: active[0]?.id ?? '',
      toAccountId: active[1]?.id ?? '',
      date: todayLocal(),
      description: t('transferDefaultDescription'),
      amount: '',
      toAmount: '',
      externalRef: '',
      validate: false,
    },
  });
  const { errors, isSubmitting } = form.formState;
  const from = active.find((a) => a.id === form.watch('fromAccountId'));
  const to = active.find((a) => a.id === form.watch('toAccountId'));
  const crossCurrency = Boolean(from && to && from.currency !== to.currency);

  const close = () => {
    setError(null);
    onClose();
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    if (crossCurrency && !positive(values.toAmount)) {
      form.setError('toAmount', { message: t('invalidAmount') });
      return;
    }
    try {
      await apiFetch(`/orgs/${organizationId}/transfers`, {
        method: 'POST',
        body: {
          ...values,
          amount: parseUserAmount(values.amount),
          toAmount: crossCurrency ? parseUserAmount(values.toAmount) : undefined,
        },
      });
      onSaved();
      close();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  });

  return (
    <Dialog
      open={open}
      onClose={close}
      title={t('transferTitle')}
      description={t('transferDescription')}
      className="w-[min(36rem,calc(100vw-2rem))]"
    >
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
        {error ? <Alert variant="error">{error}</Alert> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t('fromAccount')} error={errors.fromAccountId?.message}>
            <Select {...form.register('fromAccountId')}>
              {active.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} ({account.currency})
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label={t('toAccount')} error={errors.toAccountId?.message}>
            <Select {...form.register('toAccountId')}>
              {active.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} ({account.currency})
                </option>
              ))}
            </Select>
          </FormField>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label={from ? t('amountIn', { currency: from.currency }) : t('amount')}
            error={errors.amount?.message}
          >
            <Input
              inputMode="decimal"
              autoComplete="off"
              className="tabular-nums"
              {...form.register('amount')}
            />
          </FormField>
          {crossCurrency && to ? (
            <FormField
              label={t('receivedIn', { currency: to.currency })}
              description={t('receivedHint')}
              error={errors.toAmount?.message}
            >
              <Input
                inputMode="decimal"
                autoComplete="off"
                className="tabular-nums"
                {...form.register('toAmount')}
              />
            </FormField>
          ) : (
            <FormField label={t('date')} error={errors.date?.message}>
              <Input type="date" {...form.register('date')} />
            </FormField>
          )}
        </div>
        {crossCurrency ? (
          <FormField label={t('date')} error={errors.date?.message}>
            <Input type="date" {...form.register('date')} />
          </FormField>
        ) : null}
        <FormField label={t('description')} error={errors.description?.message}>
          <Input autoComplete="off" {...form.register('description')} />
        </FormField>
        <FormField label={t('externalRef')} description={t('optional')}>
          <Input autoComplete="off" {...form.register('externalRef')} />
        </FormField>
        {canValidate ? (
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-[var(--primary)]"
              {...form.register('validate')}
            />
            {t('validateNow')}
          </label>
        ) : null}
        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={close}>
            {t('cancel')}
          </Button>
          <Button type="submit" disabled={isSubmitting || active.length < 2}>
            {t('createTransfer')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
