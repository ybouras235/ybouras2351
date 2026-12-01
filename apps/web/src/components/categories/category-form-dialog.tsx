'use client';

import {
  CATEGORY_COLORS,
  type CategoryDto,
  type CategoryKind,
  PNL_CLASSES_BY_KIND,
  PNL_CLASSES,
} from '@financepilot/contracts';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { FormField } from '@/components/form-field';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Select } from '@/components/ui/input';
import { apiFetch } from '@/lib/api/client';
import { useApiErrorMessage } from '@/lib/use-api-error';
import { cn } from '@/lib/utils';

const formSchema = z.object({
  name: z.string().trim().min(1).max(80),
  pnlClass: z.enum(PNL_CLASSES),
  parentId: z.string(),
  color: z.string(),
});
type Values = z.infer<typeof formSchema>;

interface CategoryFormDialogProps {
  organizationId: string;
  kind: CategoryKind;
  category?: CategoryDto | undefined;
  categories: readonly CategoryDto[];
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
}

export function CategoryFormDialog({
  organizationId,
  kind,
  category,
  categories,
  open,
  onClose,
  onSaved,
}: CategoryFormDialogProps) {
  const t = useTranslations('categories');
  const tPnl = useTranslations('pnlClasses');
  const errorMessage = useApiErrorMessage();
  const [error, setError] = useState<string | null>(null);
  const hasChildren = category ? categories.some((c) => c.parentId === category.id) : false;
  // Parents possibles : catégories de premier niveau, de même nature, actives, autres qu'elle-même.
  const parents = categories.filter(
    (c) => c.kind === kind && c.parentId === null && !c.archived && c.id !== category?.id,
  );

  const form = useForm<Values>({
    resolver: zodResolver(formSchema),
    values: {
      name: category?.name ?? '',
      pnlClass: category?.pnlClass ?? (kind === 'INCOME' ? 'REVENUE' : 'OPERATING_EXPENSE'),
      parentId: category?.parentId ?? '',
      color: category?.color ?? CATEGORY_COLORS[0],
    },
  });
  const { errors, isSubmitting } = form.formState;
  const selectedColor = form.watch('color');

  const onSubmit = form.handleSubmit(async (values) => {
    setError(null);
    const body = { ...values, parentId: values.parentId === '' ? null : values.parentId };
    try {
      await apiFetch(
        category
          ? `/orgs/${organizationId}/categories/${category.id}`
          : `/orgs/${organizationId}/categories`,
        {
          method: category ? 'PATCH' : 'POST',
          body: category ? body : { ...body, kind },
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
      title={
        category
          ? t('editTitle')
          : t(kind === 'INCOME' ? 'createIncomeTitle' : 'createExpenseTitle')
      }
    >
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
        {error ? <Alert variant="error">{error}</Alert> : null}
        <FormField label={t('name')} error={errors.name?.message}>
          <Input {...form.register('name')} />
        </FormField>
        <FormField
          label={t('pnlClass')}
          description={t('pnlClassHint')}
          error={errors.pnlClass?.message}
        >
          <Select {...form.register('pnlClass')}>
            {PNL_CLASSES_BY_KIND[kind].map((pnlClass) => (
              <option key={pnlClass} value={pnlClass}>
                {tPnl(pnlClass)}
              </option>
            ))}
          </Select>
        </FormField>
        <FormField
          label={t('parent')}
          description={hasChildren ? t('parentLocked') : t('optional')}
        >
          <Select disabled={hasChildren} {...form.register('parentId')}>
            <option value="">{t('noParent')}</option>
            {parents.map((parent) => (
              <option key={parent.id} value={parent.id}>
                {parent.name}
              </option>
            ))}
          </Select>
        </FormField>
        <fieldset>
          <legend className="text-sm font-medium">{t('color')}</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {CATEGORY_COLORS.map((color) => (
              <label key={color} className="relative">
                <input
                  type="radio"
                  value={color}
                  className="peer sr-only"
                  {...form.register('color')}
                />
                <span className="sr-only">{color}</span>
                <span
                  aria-hidden="true"
                  className={cn(
                    'block size-7 cursor-pointer rounded-full ring-offset-2 ring-offset-surface peer-focus-visible:ring-2 peer-focus-visible:ring-ring',
                    selectedColor === color && 'ring-2 ring-foreground',
                  )}
                  style={{ backgroundColor: color }}
                />
              </label>
            ))}
          </div>
        </fieldset>
        <div className="mt-2 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onClose}>
            {t('cancel')}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {category ? t('save') : t('create')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
