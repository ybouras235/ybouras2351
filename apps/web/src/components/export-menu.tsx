'use client';

import { Permission } from '@financepilot/contracts';
import { Download } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import { useCan, useOrganization } from '@/components/session-context';
import { cn } from '@/lib/utils';

/**
 * Liens de téléchargement CSV / Excel d'une liste, avec ses filtres courants.
 * Simples liens GET vers le relais de même origine : le cookie de session suffit.
 */
export function ExportMenu({
  dataset,
  params,
  className,
}: {
  dataset: 'transactions' | 'documents' | 'counterparties';
  params: URLSearchParams;
  className?: string;
}) {
  const t = useTranslations('exports');
  const locale = useLocale();
  const organization = useOrganization();
  const canExport = useCan(Permission.DATA_EXPORT);
  if (!canExport) return null;
  const href = (format: 'csv' | 'xlsx') => {
    const query = new URLSearchParams(params);
    for (const key of ['page', 'pageSize', 'sort']) query.delete(key);
    query.set('format', format);
    query.set('locale', locale);
    return `/api/v1/orgs/${organization.id}/exports/${dataset}?${query.toString()}`;
  };
  const link =
    'inline-flex h-9 items-center gap-1.5 rounded-md border bg-surface px-3 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
  return (
    <div className={cn('flex items-center gap-1', className)} role="group" aria-label={t('label')}>
      <a href={href('csv')} download className={link} aria-label={t('csvLabel')}>
        <Download aria-hidden="true" className="size-4" />
        CSV
      </a>
      <a href={href('xlsx')} download className={link} aria-label={t('xlsxLabel')}>
        <Download aria-hidden="true" className="size-4" />
        Excel
      </a>
    </div>
  );
}
