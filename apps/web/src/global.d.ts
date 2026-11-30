import type messages from '../messages/fr.json';
import type { routing } from './i18n/routing';

// Typage strict des clés de traduction : le français est la référence.
declare module 'next-intl' {
  interface AppConfig {
    Locale: (typeof routing.locales)[number];
    Messages: typeof messages;
  }
}
