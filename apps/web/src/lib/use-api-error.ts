'use client';

import { useTranslations } from 'next-intl';
import { useCallback } from 'react';
import { ApiError } from './api/errors';

/** Traduit une erreur de l'API à partir de son code métier stable. */
export function useApiErrorMessage(): (error: unknown) => string {
  const t = useTranslations('errors');
  return useCallback(
    (error: unknown) => {
      if (error instanceof ApiError) {
        const key = error.code as Parameters<typeof t>[0];
        if (t.has(key)) return t(key);
        if (error.status === 0) return t('NETWORK_ERROR');
      }
      return t('generic');
    },
    [t],
  );
}
