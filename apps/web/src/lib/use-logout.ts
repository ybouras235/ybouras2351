'use client';

import { useState } from 'react';
import { useRouter } from '@/i18n/navigation';
import { apiFetch } from './api/client';

/** Déconnexion : révoque la session côté serveur puis renvoie vers la connexion. */
export function useLogout(): { logout: () => void; pending: boolean } {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const logout = () => {
    setPending(true);
    void apiFetch('/auth/logout', { method: 'POST' })
      .catch(() => undefined)
      .finally(() => {
        router.replace('/login');
        router.refresh();
      });
  };
  return { logout, pending };
}
