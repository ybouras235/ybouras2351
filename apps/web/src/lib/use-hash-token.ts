'use client';

import { useEffect, useState } from 'react';

/**
 * Lit le jeton transmis dans le fragment de l'URL (#token=…) — jamais envoyé au serveur — puis le
 * retire de la barre d'adresse et de l'historique.
 * Renvoie `undefined` tant que la lecture n'a pas eu lieu, `null` si aucun jeton n'est présent.
 */
export function useHashToken(storageKey?: string): string | null | undefined {
  const [token, setToken] = useState<string | null | undefined>(undefined);

  useEffect(() => {
    const fromHash = new URLSearchParams(window.location.hash.slice(1)).get('token');
    if (fromHash) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      if (storageKey) sessionStorage.setItem(storageKey, fromHash);
    }
    const value = fromHash ?? (storageKey ? sessionStorage.getItem(storageKey) : null);
    // Lecture d'un état externe (URL) au montage : synchronisation légitime.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(value);
  }, [storageKey]);

  return token;
}
