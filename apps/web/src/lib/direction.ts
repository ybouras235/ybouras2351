import { RTL_LOCALES } from '@financepilot/contracts';

/** Sens d'écriture de l'interface pour une langue : `rtl` pour l'arabe, `ltr` sinon. */
export function directionOf(locale: string): 'ltr' | 'rtl' {
  return (RTL_LOCALES as readonly string[]).includes(locale) ? 'rtl' : 'ltr';
}
