'use client';

import { useLocale } from 'next-intl';
import { useEffect } from 'react';
import { z } from 'zod';

/** Messages de validation Zod dans la langue de l'interface (configuration globale du navigateur). */
export function ZodLocale() {
  const locale = useLocale();
  useEffect(() => {
    z.config(z.locales[locale]());
  }, [locale]);
  return null;
}
