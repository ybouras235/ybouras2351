import createMiddleware from 'next-intl/middleware';
import { routing } from './i18n/routing';

/** Détection et préfixe de langue (/fr, /en, /ar). Next.js 16 : « proxy » remplace « middleware ». */
export default createMiddleware(routing);

export const config = {
  // Toutes les routes sauf l'API (proxifiée vers NestJS), les fichiers internes et statiques.
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
