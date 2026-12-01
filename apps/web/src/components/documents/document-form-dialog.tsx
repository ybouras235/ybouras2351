'use client';

import {
  type CategoryDto,
  type CounterpartyDto,
  type DocumentDto,
  type DocumentKind,
  MOROCCAN_VAT_RATES,
} from '@financepilot/contracts';
import { computeDocumentTotals, MoneyError } from '@financepilot/money';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { apiFetch } from '@/lib/api/client';
import { addDays, CURRENCY_OPTIONS, todayLocal } from '@/lib/currency-options';
import { formatAmount, parseUserAmount } from '@/lib/money-format';
import { useApiErrorMessage } from '@/lib/use-api-error';

const DEFAULT_TERMS_DAYS = 30;

function previewTotals(subtotal: string, taxRate: string, currency: string) {
  const parsed = parseUserAmount(subtotal);
  if (parsed === null || parsed.startsWith('-')) return null;
  try {
    return computeDocumentTotals(parsed, taxRate, currency);
  } catch (caught) {
    if (caught instanceof MoneyError) return null;
    throw caught;
  }
}

interface DocumentFormDialogProps {
  organizationId: string;
  kind: DocumentKind;
  counterparties: readonly CounterpartyDto[];
  categories: readonly CategoryDto[];
  defaultCurrency: string;
  /** Document à modifier ; absent pour une création. */
  document?: DocumentDto | undefined;
  open: boolean;
  onClose: () => void;
  onSaved: (document: DocumentDto) => void;
}

/**
 * Saisie d'une facture (émise ou fournisseur). Le TTC affiché n'est qu'un aperçu : le serveur
 * recalcule la TVA et le TTC avec la même bibliothèque décimale.
 */
export function DocumentFormDialog({
  organizationId,
  kind,
  counterparties,
  categories,
  defaultCurrency,
  document,
  open,
  onClose,
  onSaved,
}: DocumentFormDialogProps) {
  const t = useTranslations('documents');
  const tKind = useTranslations(`documents.${kind}`);
  const locale = useLocale();
  const errorMessage = useApiErrorMessage();
  const [error, setError] = useState<string | null>(null);
  const issued = document !== undefined && document.lifecycle !== 'DRAFT';

  const schema = useMemo(
    () =>
      z
        .object({
          counterpartyId: z.string(),
          reference: z.string().trim().max(60),
          issueDate: z.iso.date(),
          dueDate: z.iso.date(),
          currency: z.string().length(3),
          subtotal: z.string().refine(
            (value) => {
              const parsed = parseUserAmount(value);
              return parsed !== null && !parsed.startsWith('-');
            },
            { error: t('invalidAmount') },
          ),
          taxRate: z.string(),
          categoryId: z.string(),
          description: z.string().trim().max(500),
        })
        .refine((value) => value.dueDate >= value.issueDate, {
          path: ['dueDate'],
          error: t('dueBeforeIssue'),
        }),
    [t],
  );
  type Values = z.infer<typeof schema>;
  const today = todayLocal();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    values: {
      counterpartyId: document?.counterparty?.id ?? '',
      reference: document?.reference ?? '',
      issueDate: document?.issueDate ?? today,
      dueDate: document?.dueDate ?? addDays(today, DEFAULT_TERMS_DAYS),
      currency: document?.currency ?? defaultCurrency,
      subtotal: document?.subtotal ?? '',
      taxRate: document?.taxRate ?? '20',
      categoryId: document?.category?.id ?? '',
      description: document?.description ?? '',
    },
  });
  const { errors, isSubmitting } = form.formState;
  const [subtotal, taxRate, currency] = form.watch(['subtotal', 'taxRate', 'currency']);

  // Aperçu HT / TVA / TTC, avec le même arrondi que le serveur.
  const preview = previewTotals(subtotal, taxRate, currency);

  const categoryKind = kind === 'INVOICE' ? 'INCOME' : 'EXPENSE';
  const categoryOptions = categories.filter(
    (c) => c.kind === categoryKind && (!c.archived || c.id === document?.category?.id),
  );
  const roots = categoryOptions.filter((c) => c.parentId === null);
  const partyOptions = counterparties.filter(
    (c) => !c.archived || c.id === document?.counterparty?.id,
  );

  const close = () => {
    setError(null);
    onClose();
  };

  const submit = async (values: Values) => {
    setError(null);
    const editable = {
      reference: values.reference,
      dueDate: values.dueDate,
      description: values.description,
    };
    const financial = {
      counterpartyId: values.counterpartyId === '' ? null : values.counterpartyId,
      issueDate: values.issueDate,
      currency: values.currency,
      subtotal: parseUserAmount(values.subtotal),
      taxRate: values.taxRate,
      categoryId: values.categoryId === '' ? null : values.categoryId,
    };
    try {
      const saved = document
        ? await apiFetch<DocumentDto>(`/orgs/${organizationId}/documents/${document.id}`, {
            method: 'PATCH',
            body: { ...editable, ...(issued ? {} : financial), version: document.version },
          })
        : await apiFetch<DocumentDto>(`/orgs/${organizationId}/documents`, {
            method: 'POST',
            body: { kind, ...editable, ...financial },
          });
      onSaved(saved);
      close();
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title={document ? t('editTitle') : tKind('createTitle')}
      description={issued ? t('issuedEditHint') : undefined}
      className="w-[min(40rem,calc(100vw-2rem))]"
    >
      <form
        noValidate
        onSubmit={(event) => void form.handleSubmit(submit)(event)}
        className="flex flex-col gap-4"
      >
        {error ? <Alert variant="error">{error}</Alert> : null}
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label={tKind('counterparty')} description={t('optional')}>
            <Select
              disabled={issued}
              {...form.register('counterpartyId', {
                onChange: (event: { target: { value: string } }) => {
                  // Propose l'échéance selon le délai de paiement du tiers.
                  const party = counterparties.find((c) => c.id === event.target.value);
                  if (party && party.paymentTermsDays !== null && !document) {
                    form.setValue(
                      'dueDate',
                      addDays(form.getValues('issueDate'), party.paymentTermsDays),
                    );
                  }
                },
              })}
            >
              <option value="">{tKind('noCounterparty')}</option>
              {partyOptions.map((party) => (
                <option key={party.id} value={party.id}>
                  {party.name}
                </option>
              ))}
            </Select>
          </FormField>
          <FormField
            label={t('reference')}
            description={t('optional')}
            error={errors.reference?.message}
          >
            <Input autoComplete="off" {...form.register('reference')} />
          </FormField>
          <FormField label={t('issueDate')} error={errors.issueDate?.message}>
            <Input type="date" disabled={issued} {...form.register('issueDate')} />
          </FormField>
          <FormField label={t('dueDate')} error={errors.dueDate?.message}>
            <Input type="date" {...form.register('dueDate')} />
          </FormField>
          <FormField label={t('subtotal')} error={errors.subtotal?.message}>
            <Input
              inputMode="decimal"
              autoComplete="off"
              className="tabular-nums"
              disabled={issued}
              {...form.register('subtotal')}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label={t('taxRate')}>
              <Select disabled={issued} {...form.register('taxRate')}>
                {MOROCCAN_VAT_RATES.map((rate) => (
                  <option key={rate} value={rate}>
                    {`${rate} %`}
                  </option>
                ))}
              </Select>
            </FormField>
            <FormField label={t('currency')}>
              <Select disabled={issued} {...form.register('currency')}>
                {CURRENCY_OPTIONS.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>
        </div>

        <dl
          className="grid grid-cols-3 gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm"
          aria-live="polite"
          data-testid="document-preview"
        >
          {(
            [
              ['subtotalShort', preview?.subtotal],
              ['taxAmount', preview?.taxAmount],
              ['total', preview?.total],
            ] as const
          ).map(([key, value]) => (
            <div key={key}>
              <dt className="text-xs text-muted-foreground">{t(key)}</dt>
              <dd className="font-medium tabular-nums">
                {value ? formatAmount(value.toString(), currency, locale) : '—'}
              </dd>
            </div>
          ))}
        </dl>

        <FormField label={t('category')} description={t('optional')}>
          <Select disabled={issued} {...form.register('categoryId')}>
            <option value="">{t('uncategorized')}</option>
            {roots.map((root) => [
              <option key={root.id} value={root.id}>
                {root.name}
              </option>,
              ...categoryOptions
                .filter((c) => c.parentId === root.id)
                .map((child) => (
                  <option key={child.id} value={child.id}>
                    {`— ${child.name}`}
                  </option>
                )),
            ])}
          </Select>
        </FormField>
        <FormField
          label={t('description')}
          description={t('optional')}
          error={errors.description?.message}
        >
          <Input autoComplete="off" {...form.register('description')} />
        </FormField>
        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={close}>
            {t('back')}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {document ? t('save') : t('saveDraft')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
