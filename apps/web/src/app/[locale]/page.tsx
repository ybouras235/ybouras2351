import { resolveLocale } from '@/i18n/locale';
import { redirect } from '@/i18n/navigation';

/** La page principale après connexion est le tableau de bord (§4.3 du cahier des charges). */
export default async function LocaleIndex({ params }: { params: Promise<{ locale: string }> }) {
  const locale = resolveLocale((await params).locale);
  redirect({ href: '/dashboard', locale });
}
