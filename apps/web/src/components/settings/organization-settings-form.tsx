'use client';

import {
  ISO_4217_CURRENCIES,
  type OrganizationDto,
  Permission,
  type UpdateOrganizationInput,
  updateOrganizationSchema,
} from '@financepilot/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { FormField } from '@/components/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { useRouter } from '@/i18n/navigation';
import { apiFetch } from '@/lib/api/client';
import { parseUserAmount } from '@/lib/money-format';
import { MONTHS, monthLabel, PREFERRED_CURRENCIES, TIMEZONES } from '@/lib/organization-options';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { useCan, useOrganization } from '../session-context';

export function OrganizationSettingsForm() {
  const t = useTranslations('organization');
  const locale = useLocale();
  const router = useRouter();
  const organization = useOrganization();
  const canEdit = useCan(Permission.ORG_UPDATE);
  const errorMessage = useApiErrorMessage();
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(
    null,
  );
  const form = useForm<UpdateOrganizationInput>({
    resolver: zodResolver(updateOrganizationSchema),
    defaultValues: {
      legalName: organization.legalName,
      tradeName: organization.tradeName ?? '',
      industry: organization.industry ?? '',
      taxId: organization.taxId ?? '',
      email: organization.email ?? '',
      phone: organization.phone ?? '',
      baseCurrency: organization.baseCurrency as UpdateOrganizationInput['baseCurrency'],
      timezone: organization.timezone,
      locale: organization.locale,
      fiscalYearStartMonth: organization.fiscalYearStartMonth,
      lowCashThreshold: organization.lowCashThreshold,
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFeedback(null);
    try {
      const updated = await apiFetch<OrganizationDto>(`/orgs/${organization.id}`, {
        method: 'PATCH',
        body: values,
      });
      form.reset(form.getValues());
      setFeedback({ kind: 'success', message: t('saved') });
      if (
        updated.legalName !== organization.legalName ||
        updated.tradeName !== organization.tradeName
      )
        router.refresh();
    } catch (caught) {
      setFeedback({ kind: 'error', message: errorMessage(caught) });
    }
  });

  return (
    <Card className="max-w-3xl">
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex flex-col gap-4">
        {!canEdit ? <Alert variant="info">{t('readOnly')}</Alert> : null}
        {feedback ? <Alert variant={feedback.kind}>{feedback.message}</Alert> : null}
        <fieldset disabled={!canEdit} className="grid gap-4 sm:grid-cols-2">
          <FormField label={t('legalName')} error={errors.legalName?.message}>
            <Input {...form.register('legalName')} />
          </FormField>
          <FormField label={t('tradeName')} error={errors.tradeName?.message}>
            <Input {...form.register('tradeName')} />
          </FormField>
          <FormField label={t('industry')} error={errors.industry?.message}>
            <Input {...form.register('industry')} />
          </FormField>
          <FormField label={t('taxId')} description={t('taxIdHint')} error={errors.taxId?.message}>
            <Input {...form.register('taxId')} />
          </FormField>
          <FormField label={t('email')} error={errors.email?.message}>
            <Input type="email" {...form.register('email')} />
          </FormField>
          <FormField label={t('phone')} error={errors.phone?.message}>
            <Input type="tel" {...form.register('phone')} />
          </FormField>
          <FormField
            label={t('baseCurrency')}
            description={
              organization.baseCurrencyLocked ? t('baseCurrencyLocked') : t('baseCurrencyHint')
            }
            error={errors.baseCurrency?.message}
          >
            <Select disabled={organization.baseCurrencyLocked} {...form.register('baseCurrency')}>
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
          <FormField label={t('timezone')} error={errors.timezone?.message}>
            <Select {...form.register('timezone')}>
              {[...new Set([organization.timezone, ...TIMEZONES])].map((zone) => (
                <option key={zone} value={zone}>
                  {zone}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField
            label={t('lowCashThreshold', { currency: organization.baseCurrency })}
            description={t('lowCashThresholdHint')}
            error={errors.lowCashThreshold ? t('lowCashThresholdInvalid') : undefined}
          >
            <Input
              inputMode="decimal"
              {...form.register('lowCashThreshold', {
                // Champ vide = pas de seuil ; sinon « 50 000,00 » devient « 50000.00 ».
                setValueAs: (value: string | null) =>
                  value === null || value.trim() === '' ? null : (parseUserAmount(value) ?? value),
              })}
            />
          </FormField>
          <FormField label={t('locale')} error={errors.locale?.message}>
            <Select {...form.register('locale')}>
              <option value="fr">Français</option>
              <option value="en">English</option>
              <option value="ar">العربية</option>
            </Select>
          </FormField>
        </fieldset>
        {canEdit ? (
          <div>
            <Button type="submit" disabled={isSubmitting || !isDirty}>
              {t('save')}
            </Button>
          </div>
        ) : null}
      </form>
    </Card>
  );
}
