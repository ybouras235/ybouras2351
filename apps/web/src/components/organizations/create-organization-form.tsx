'use client';

import {
  type CreateOrganizationInput,
  createOrganizationSchema,
  ISO_4217_CURRENCIES,
  type OrganizationDto,
} from '@financepilot/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input, Select } from '@/components/ui/input';
import { useRouter } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { MONTHS, monthLabel, PREFERRED_CURRENCIES, TIMEZONES } from '@/lib/organization-options';
import { useApiErrorMessage } from '@/lib/use-api-error';

export function CreateOrganizationForm({ disabled }: { disabled: boolean }) {
  const t = useTranslations('organization');
  const locale = useLocale() as NonNullable<CreateOrganizationInput['locale']>;
  const router = useRouter();
  const errorMessage = useApiErrorMessage();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<CreateOrganizationInput>({
    resolver: zodResolver(createOrganizationSchema),
    defaultValues: {
      legalName: '',
      tradeName: '',
      industry: '',
      baseCurrency: 'MAD',
      timezone: 'Africa/Casablanca',
      fiscalYearStartMonth: 1,
      locale,
    },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    try {
      const organization = await apiFetch<OrganizationDto>('/orgs', {
        method: 'POST',
        body: values,
      });
      router.replace(`/o/${organization.id}/dashboard`);
      router.refresh();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  });

  return (
    <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-4">
      {error ? <Alert variant="error">{error}</Alert> : null}
      <fieldset disabled={disabled} className="flex flex-col gap-4 disabled:opacity-60">
        <FormField label={t('legalName')} error={errors.legalName?.message}>
          <Input autoComplete="organization" {...form.register('legalName')} />
        </FormField>
        <FormField
          label={t('tradeName')}
          description={t('optional')}
          error={errors.tradeName?.message}
        >
          <Input {...form.register('tradeName')} />
        </FormField>
        <FormField
          label={t('industry')}
          description={t('optional')}
          error={errors.industry?.message}
        >
          <Input {...form.register('industry')} />
        </FormField>
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            label={t('baseCurrency')}
            description={t('baseCurrencyHint')}
            error={errors.baseCurrency?.message}
          >
            <Select {...form.register('baseCurrency')}>
              {[
                ...PREFERRED_CURRENCIES,
                ...ISO_4217_CURRENCIES.filter(
                  (c) => !(PREFERRED_CURRENCIES as readonly string[]).includes(c),
                ),
              ].map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField label={t('fiscalYearStart')} error={errors.fiscalYearStartMonth?.message}>
            <Select {...form.register('fiscalYearStartMonth', { valueAsNumber: true })}>
              {MONTHS.map((month) => (
                <option key={month} value={month}>
                  {monthLabel(month, locale)}
                </option>
              ))}
            </Select>
          </FormField>
        </div>
        <FormField label={t('timezone')} error={errors.timezone?.message}>
          <Select {...form.register('timezone')}>
            {TIMEZONES.map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </Select>
        </FormField>
        <Button type="submit" disabled={isSubmitting}>
          {t('create')}
        </Button>
      </fieldset>
    </form>
  );
}
