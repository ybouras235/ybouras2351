import { cookies } from 'next/headers';
import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell';
import { OrganizationProvider } from '@/components/session-context';
import { getOrganization } from '@/lib/api/server';
import { parseSidebarPreference, SIDEBAR_COOKIE } from '@/lib/sidebar-preference';

/** Espace d'une organisation : 404 si l'utilisateur n'en est pas membre (vérifié par l'API). */
export default async function OrganizationLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ orgId: string }>;
}) {
  const [organization, cookieStore] = await Promise.all([
    getOrganization((await params).orgId),
    cookies(),
  ]);
  if (!organization) notFound();
  // État compact/étendu lu côté serveur : pas de saut de mise en page au chargement.
  const sidebar = parseSidebarPreference(cookieStore.get(SIDEBAR_COOKIE)?.value);
  return (
    <OrganizationProvider value={organization}>
      <AppShell initialSidebar={sidebar}>{children}</AppShell>
    </OrganizationProvider>
  );
}
