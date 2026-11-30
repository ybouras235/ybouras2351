import { type Request } from 'express';
import { AsyncLocalStorage } from 'node:async_hooks';

interface Store {
  req: Request & { id?: unknown };
}

const storage = new AsyncLocalStorage<Store>();

export interface RequestMetadata {
  requestId: string | null;
  ip: string | null;
  userAgent: string | null;
}

/**
 * Contexte de la requête HTTP courante (identifiant, IP, user-agent), accessible partout
 * sans le passer en paramètre — utilisé notamment par le journal d'audit.
 */
export const RequestContext = {
  run<T>(req: Request, callback: () => T): T {
    return storage.run({ req }, callback);
  },

  metadata(): RequestMetadata {
    const req = storage.getStore()?.req;
    if (!req) return { requestId: null, ip: null, userAgent: null };
    return {
      requestId: typeof req.id === 'string' ? req.id : null,
      ip: req.ip ?? null,
      userAgent: req.get('user-agent')?.slice(0, 512) ?? null,
    };
  },
};
