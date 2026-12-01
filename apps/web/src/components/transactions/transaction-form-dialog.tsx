'use client';

import {
  type CategoryDto,
  type CounterpartyDto,
  type FinancialAccountDto,
  Permission,
  SINGLE_TRANSACTION_TYPES,
  type TransactionDto,
} from '@financepilot/contracts';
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
import { ApiError } from '@/lib/api/errors';
import { todayLocal } from '@/lib/currency-options';
import { parseUserAmount } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { cn } from '@/lib/utils';

interface TransactionFormDialogProps {
  organizationId: string;
  accounts: readonly FinancialAccountDto[];
  categories: readonly CategoryDto[];
  counterparties: readonly CounterpartyDto[];
  /** Brouillon à modifier ; absent pour une saisie. */
  transaction?: TransactionDto | undefined;
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function TransactionFormDialog({
  organizationId,
  accounts,
  categories,
  counterparties,
  transaction,
  open,
  onClose,
  onSaved,
}: TransactionFormDialogProps) {
  const t = useTranslations('transactions');
  const tTypes = useTranslations('transactionTypes');
  const errorMessage = useApiErrorMessage();
  const canValidate = useCan(Permission.TRANSACTIONS_VALIDATE);
  const [error, setError] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState(false);

  const schema = useMemo(
    () =>
      z.object({
        type: z.enum(SINGLE_TRANSACTION_TYPES),
        accountId: z.string().min(1, { error: t('required') }),
        date: z.iso.date(),
        description: z.string().trim().min(1).max(255),
        amount: z.string().refine(
          (value) => {
            const parsed = parseUserAmount(value);
            return parsed !== null && !parsed.startsWith('-') && /[1-9]/.test(parsed);
          },
          { error: t('invalidAmount') },
        ),
        direction: z.enum(['IN', 'OUT']),
        categoryId: z.string(),
        counterpartyId: z.string(),
        externalRef: z.string().trim().max(100),
        validate: z.boolean(),
      }),
    [t],
  );
  type Values = z.infer<typeof schema>;
  const activeAccounts = accounts.filter((a) => a.isActive || a.id === transaction?.account.id);
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    values: {
      type: (transaction?.type ?? 'EXPENSE') as Values['type'],
      accountId: transaction?.account.id ?? activeAccounts[0]?.id ?? '',
      date: transaction?.date ?? todayLocal(),
      description: transaction?.description ?? '',
      amount: transaction?.amount ?? '',
      direction: transaction?.direction ?? 'OUT',
      categoryId: transaction?.category?.id ?? '',
      counterpartyId: transaction?.counterparty?.id ?? '',
      externalRef: transaction?.externalRef ?? '',
      validate: false,
    },
  });
  const { errors, isSubmitting } = form.formState;
  const type = form.watch('type');
  const kind = type === 'INCOME' ? 'INCOME' : 'EXPENSE';
  // Catégories proposées : même nature, actives, parents suivis de leurs sous-catégories.
  const options = categories.filter((c) => c.kind === kind && !c.archived);
  const roots = options.filter((c) => c.parentId === null);
  // Revenu → client, dépense → fournisseur (un transfert ou un ajustement n'a pas de tiers).
  const partyKind = type === 'INCOME' ? 'CUSTOMER' : type === 'EXPENSE' ? 'SUPPLIER' : null;
  const parties = counterparties.filter(
    (c) => c.kind === partyKind && (!c.archived || c.id === transaction?.counterparty?.id),
  );

  const close = () => {
    setError(null);
    setDuplicate(false);
    onClose();
  };

  const submit = async (values: Values, allowDuplicate: boolean) => {
    setError(null);
    const common = {
      accountId: values.accountId,
      date: values.date,
      description: values.description,
      amount: parseUserAmount(values.amount),
      externalRef: values.externalRef,
      ...(values.type === 'ADJUSTMENT' ? { direction: values.direction } : {}),
      ...(values.type === 'ADJUSTMENT'
        ? {}
        : { categoryId: values.categoryId === '' ? null : values.categoryId }),
      ...(partyKind
        ? { counterpartyId: values.counterpartyId === '' ? null : values.counterpartyId }
        : {}),
    };
    try {
      if (transaction) {
        await apiFetch(`/orgs/${organizationId}/transactions/${transaction.id}`, {
          method: 'PATCH',
          body: { ...common, version: transaction.version },
        });
      } else {
        await apiFetch(`/orgs/${organizationId}/transactions`, {
          method: 'POST',
          body: { ...common, type: values.type, validate: values.validate, allowDuplicate },
        });
      }
      onSaved();
      close();
    } catch (caught) {
      if (caught instanceof ApiError && caught.code === 'POSSIBLE_DUPLICATE') {
        setDuplicate(true);
        return;
      }
      setError(errorMessage(caught));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title={transaction ? t('editTitle') : t('createTitle')}
      className="w-[min(36rem,calc(100vw-2rem))]"
    >
      <form
        noValidate
        onSubmit={(event) => void form.handleSubmit((values) => submit(values, false))(event)}
        className="flex flex-col gap-4"
      >
        {error ? <Alert variant="error">{error}</Alert> : null}
        {duplicate ? (
          <Alert variant="error">
            <p>{t('duplicateWarning')}</p>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="mt-2"
              onClick={() => void form.handleSubmit((values) => submit(values, true))()}
            >
              {t('createAnyway')}
            </Button>
          </Alert>
        ) : null}

        {transaction ? (
          <p className="text-sm text-muted-foreground">
            {t('typeFixed', { type: tTypes(transaction.type) })}
          </p>
        ) : (
          <fieldset>
            <legend className="text-sm font-medium">{t('type')}</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {SINGLE_TRANSACTION_TYPES.map((value) => (
                <label
                  key={value}
                  className={cn(
                    'flex cursor-pointer items-center justify-center rounded-md border px-2 py-2 text-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring',
                    type === value
                      ? 'border-primary bg-accent font-medium text-accent-foreground'
                      : 'bg-surface',
                  )}
                >
                  <input
                    type="radio"
                    value={value}
                    className="sr-only"
                    {...form.register('type', {
                      onChange: () => {
                        form.setValue('counterpartyId', '');
                      },
                    })}
                  />
                  {tTypes(value)}
                </label>
              ))}
            </div>
          </fieldset>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={t('account')} error={errors.accountId?.message}>
            <Select {...form.register('accountId')}>
              {activeAccounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} ({account.currency})
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label={t('date')} error={errors.date?.message}>
            <Input type="date" {...form.register('date')} />
          </FormField>
        </div>
        <FormField label={t('description')} error={errors.description?.message}>
          <Input autoComplete="off" {...form.register('description')} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label={t('amount')}
            description={t('amountHint')}
            error={errors.amount?.message}
          >
            <Input
              inputMode="decimal"
              autoComplete="off"
              className="tabular-nums"
              {...form.register('amount')}
            />
          </FormField>
          {type === 'ADJUSTMENT' ? (
            <FormField label={t('direction')}>
              <Select {...form.register('direction')}>
                <option value="IN">{t('directionIn')}</option>
                <option value="OUT">{t('directionOut')}</option>
              </Select>
            </FormField>
          ) : (
            <FormField label={t('category')} description={t('optional')}>
              <Select {...form.register('categoryId')}>
                <option value="">{t('uncategorized')}</option>
                {roots.map((root) => [
                  <option key={root.id} value={root.id}>
                    {root.name}
                  </option>,
                  ...options
                    .filter((c) => c.parentId === root.id)
                    .map((child) => (
                      <option key={child.id} value={child.id}>
                        {`— ${child.name}`}
                      </option>
                    )),
                ])}
              </Select>
            </FormField>
          )}
        </div>
        {partyKind ? (
          <FormField
            label={partyKind === 'CUSTOMER' ? t('customer') : t('supplier')}
            description={t('optional')}
          >
            <Select {...form.register('counterpartyId')}>
              <option value="">{t('noCounterparty')}</option>
              {parties.map((party) => (
                <option key={party.id} value={party.id}>
                  {party.name}
                </option>
              ))}
            </Select>
          </FormField>
        ) : null}
        <FormField
          label={t('externalRef')}
          description={t('optional')}
          error={errors.externalRef?.message}
        >
          <Input autoComplete="off" {...form.register('externalRef')} />
        </FormField>
        {!transaction && canValidate ? (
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
          <Button type="submit" disabled={isSubmitting}>
            {transaction ? t('save') : t('create')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
