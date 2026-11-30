import { redirect } from '@/i18n/navigation';
import { resolveLocale } from '@/i18n/locale';
import { getMe } from '@/lib/api/server';

/** Point d'entrée : connexion, création d'organisation, ou tableau de bord de la première organisation. */
export default async function LocaleIndex({ params }: { params: Promise<{ locale: string }> }) {
  const locale = resolveLocale((await params).locale);
  const me = await getMe();
  if (!me) return redirect({ href: '/login', locale });
  const first = me.memberships[0];
  return redirect({ href: first ? `/o/${first.organizationId}/dashboard` : '/onboarding', locale });
}
