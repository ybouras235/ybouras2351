'use client';

import { type ExchangeRateDto, ISO_4217_CURRENCIES, Permission } from '@financepilot/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock } from 'lucide-react';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/form-field';
import { useCan, useOrganization } from '@/components/session-context';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmButton } from '@/components/ui/confirm-button';
import { Input, Select } from '@/components/ui/input';
import { TableScroll } from '@/components/ui/table-scroll';
import { apiFetch } from '@/lib/api/client';
import { CURRENCY_OPTIONS, todayLocal } from '@/lib/currency-options';
import { formatRate, parseUserRate } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useResource } from '@/lib/use-resource';

export function ExchangeRatesPanel() {
  const t = useTranslations('currencies');
  const locale = useLocale();
  const format = useFormatter();
  const errorMessage = useApiErrorMessage();
  const organization = useOrganization();
  const canWrite = useCan(Permission.ACCOUNTS_WRITE);
  const path = `/orgs/${organization.id}/exchange-rates`;
  const [rates, reload] = useResource<ExchangeRateDto[]>(path);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );
  const base = organization.baseCurrency;

  const schema = useMemo(
    () =>
      z.object({
        currency: z.enum(ISO_4217_CURRENCIES),
        rate: z
          .string()
          .refine((value) => parseUserRate(value) !== null, { error: t('invalidRate') }),
        rateDate: z.iso.date(),
      }),
    [t],
  );
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      currency: (base === 'EUR' ? 'USD' : 'EUR') as Values['currency'],
      rate: '',
      rateDate: todayLocal(),
    },
  });
  const currency = form.watch('currency');

  const onSubmit = form.handleSubmit(async (values) => {
    setFeedback(null);
    try {
      await apiFetch(path, {
        method: 'POST',
        body: { ...values, rate: parseUserRate(values.rate) },
      });
      setFeedback({ kind: 'success', message: t('saved') });
      form.reset({ ...values, rate: '' });
      reload();
    } catch (error) {
      setFeedback({ kind: 'error', message: errorMessage(error) });
    }
  });

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <h2 className="text-lg font-semibold">{t('baseTitle')}</h2>
        <p
          className="mt-2 flex items-center gap-2 text-2xl font-semibold"
          data-testid="base-currency"
        >
          {base}
          {organization.baseCurrencyLocked ? (
            <Lock aria-hidden="true" className="size-4 text-muted-foreground" />
          ) : null}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {organization.baseCurrencyLocked ? t('baseLocked') : t('baseEditable')}
        </p>
      </Card>

      <Card className="p-0">
        <div className="p-6 pb-4">
          <h2 className="text-lg font-semibold">{t('ratesTitle')}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{t('ratesDescription', { base })}</p>
        </div>
        {canWrite ? (
          <form
            noValidate
            onSubmit={(event) => void onSubmit(event)}
            className="grid gap-4 border-t px-6 py-4 sm:grid-cols-[10rem_1fr_11rem_auto] sm:items-start"
          >
            <FormField label={t('currency')} error={form.formState.errors.currency?.message}>
              <Select {...form.register('currency')}>
                {CURRENCY_OPTIONS.filter((code) => code !== base).map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField
              label={t('rate', { currency, base })}
              error={form.formState.errors.rate?.message}
            >
              <Input
                inputMode="decimal"
                autoComplete="off"
                className="tabular-nums"
                {...form.register('rate')}
              />
            </FormField>
            <FormField label={t('date')} error={form.formState.errors.rateDate?.message}>
              <Input type="date" {...form.register('rateDate')} />
            </FormField>
            <Button type="submit" className="sm:mt-6" disabled={form.formState.isSubmitting}>
              {t('save')}
            </Button>
          </form>
        ) : null}
        {feedback ? (
          <Alert variant={feedback.kind} className="mx-6 mb-4">
            {feedback.message}
          </Alert>
        ) : null}
        {rates.status === 'loading' ? (
          <p className="px-6 pb-6" role="status">
            {t('loading')}
          </p>
        ) : null}
        {rates.status === 'error' ? (
          <Alert variant="error" className="mx-6 mb-6">
            {errorMessage(rates.error)}
          </Alert>
        ) : null}
        {rates.status === 'success' && rates.data.length === 0 ? (
          <p className="border-t px-6 py-4 text-sm text-muted-foreground">{t('empty')}</p>
        ) : null}
        {rates.status === 'success' && rates.data.length > 0 ? (
          <TableScroll label={t('ratesTitle')}>
            <table className="w-full text-sm">
              <caption className="sr-only">{t('ratesTitle')}</caption>
              <thead className="border-y bg-muted/50 text-xs uppercase text-muted-foreground">
                <tr>
                  <th scope="col" className="px-6 py-2 text-start font-medium">
                    {t('date')}
                  </th>
                  <th scope="col" className="px-6 py-2 text-start font-medium">
                    {t('conversion')}
                  </th>
                  {canWrite ? (
                    <th scope="col" className="px-6 py-2">
                      <span className="sr-only">{t('actions')}</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y">
                {rates.data.map((rate) => (
                  <tr key={rate.id} data-testid={`rate-${rate.currency}-${rate.rateDate}`}>
                    <td className="whitespace-nowrap px-6 py-3 tabular-nums">
                      {format.dateTime(new Date(`${rate.rateDate}T12:00:00Z`), {
                        dateStyle: 'medium',
                      })}
                    </td>
                    <td className="px-6 py-3 tabular-nums" dir="ltr">
                      1 {rate.currency} = {formatRate(rate.rate, locale)} {rate.baseCurrency}
                    </td>
                    {canWrite ? (
                      <td className="px-6 py-3 text-end">
                        <ConfirmButton
                          variant="ghost"
                          size="sm"
                          title={t('deleteTitle')}
                          description={t('deleteDescription', { currency: rate.currency })}
                          confirmLabel={t('delete')}
                          onConfirm={() => {
                            apiFetch(`${path}/${rate.id}`, { method: 'DELETE' }).then(
                              () => {
                                setFeedback({ kind: 'success', message: t('deleted') });
                                reload();
                              },
                              (error: unknown) => {
                                setFeedback({ kind: 'error', message: errorMessage(error) });
                              },
                            );
                          }}
                        >
                          {t('delete')}
                        </ConfirmButton>
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        ) : null}
      </Card>
    </div>
  );
}
