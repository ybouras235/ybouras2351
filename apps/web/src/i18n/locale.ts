import { notFound } from 'next/navigation';
import { hasLocale } from 'next-intl';
import { routing } from './routing';

export type AppLocale = (typeof routing.locales)[number];

/** Valide le segment [locale] de l'URL ; renvoie une 404 pour une langue non prise en charge. */
export function resolveLocale(value: string): AppLocale {
  if (!hasLocale(routing.locales, value)) notFound();
  return value;
}
