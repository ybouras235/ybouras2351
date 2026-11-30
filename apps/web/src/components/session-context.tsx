'use client';

import {
  hasPermission,
  type MeResponse,
  type OrganizationDto,
  type Permission,
} from '@financepilot/contracts';
import { createContext, type ReactNode, useContext } from 'react';

const SessionContext = createContext<MeResponse | null>(null);
const OrganizationContext = createContext<OrganizationDto | null>(null);

export function SessionProvider({ value, children }: { value: MeResponse; children: ReactNode }) {
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function OrganizationProvider({
  value,
  children,
}: {
  value: OrganizationDto;
  children: ReactNode;
}) {
  return <OrganizationContext.Provider value={value}>{children}</OrganizationContext.Provider>;
}

export function useSession(): MeResponse {
  const session = useContext(SessionContext);
  if (!session) throw new Error('useSession doit être utilisé sous SessionProvider');
  return session;
}

export function useOrganization(): OrganizationDto {
  const organization = useContext(OrganizationContext);
  if (!organization) throw new Error('useOrganization doit être utilisé sous OrganizationProvider');
  return organization;
}

/**
 * Indique si le rôle courant dispose d'une permission — uniquement pour adapter l'interface :
 * l'API applique toujours la vérification côté serveur.
 */
export function useCan(permission: Permission): boolean {
  return hasPermission(useOrganization().myRole, permission);
}
