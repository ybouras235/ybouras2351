import type { Role } from '@prisma/client';

declare global {
  namespace Express {
    interface Request {
      /** Utilisateur et session authentifiés (renseigné par SessionAuthGuard). */
      auth?: {
        userId: string;
        sessionId: string;
        email: string;
        emailVerified: boolean;
      };
      /** Appartenance à l'organisation de l'URL (renseignée par OrgAccessGuard). */
      membership?: {
        id: string;
        organizationId: string;
        role: Role;
      };
    }
  }
}

export {};
