import 'server-only';
import type { MeResponse, OrganizationDto } from '@financepilot/contracts';
import { cookies, headers } from 'next/headers';
import { cache } from 'react';
import { ApiError } from './errors';

/**
 * Appel de l'API depuis un composant serveur : interroge directement l'API interne en
 * transmettant le cookie de session et l'IP d'origine du visiteur.
 */
export async function serverFetch<T>(path: string): Promise<T> {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const forwardedFor = headerStore.get('x-forwarded-for');
  const response = await fetch(
    `${process.env.API_INTERNAL_URL ?? 'http://localhost:3001'}/api/v1${path}`,
    {
      cache: 'no-store',
      headers: {
        accept: 'application/json',
        cookie: cookieStore.toString(),
        ...(forwardedFor ? { 'x-forwarded-for': forwardedFor } : {}),
      },
    },
  );
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, payload ?? {});
  return payload as T;
}

/** Utilisateur connecté, ou null (dédupliqué au sein d'un même rendu). */
export const getMe = cache(async (): Promise<MeResponse | null> => {
  try {
    return await serverFetch<MeResponse>('/auth/me');
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
});

/** Organisation de l'URL, ou null si l'utilisateur n'en est pas membre (404). */
export const getOrganization = cache(async (orgId: string): Promise<OrganizationDto | null> => {
  try {
    return await serverFetch<OrganizationDto>(`/orgs/${encodeURIComponent(orgId)}`);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
});
