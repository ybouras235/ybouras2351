import type { ReactNode } from 'react';
import { SessionProvider } from '@/components/session-context';
import { resolveLocale } from '@/i18n/locale';
import { redirect } from '@/i18n/navigation';
import { getMe } from '@/lib/api/server';

/** Espace authentifié : sans session valide, redirection vers la connexion. */
export default async function AuthenticatedLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const locale = resolveLocale((await params).locale);
  const me = await getMe();
  if (!me) return redirect({ href: '/login', locale });
  return <SessionProvider value={me}>{children}</SessionProvider>;
}
