import { resolveLocale } from '@/i18n/locale';
import { redirect } from '@/i18n/navigation';
import { getMe } from '@/lib/api/server';

/**
 * Lien des emails (« /notifications ») : les notifications sont celles de l'utilisateur, toutes
 * organisations confondues ; elles s'affichent dans l'espace de sa première organisation.
 */
export default async function NotificationsRedirect({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const locale = resolveLocale((await params).locale);
  const me = await getMe();
  const first = me?.memberships[0];
  return redirect({
    href: first ? `/o/${first.organizationId}/notifications` : '/onboarding',
    locale,
  });
}
