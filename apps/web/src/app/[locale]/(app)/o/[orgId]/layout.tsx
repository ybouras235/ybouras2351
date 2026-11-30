import { notFound } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/app-shell';
import { OrganizationProvider } from '@/components/session-context';
import { getOrganization } from '@/lib/api/server';

/** Espace d'une organisation : 404 si l'utilisateur n'en est pas membre (vérifié par l'API). */
export default async function OrganizationLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ orgId: string }>;
}) {
  const organization = await getOrganization((await params).orgId);
  if (!organization) notFound();
  return (
    <OrganizationProvider value={organization}>
      <AppShell>{children}</AppShell>
    </OrganizationProvider>
  );
}
