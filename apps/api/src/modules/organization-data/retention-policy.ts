/**
 * Politique de conservation (CDC §9, docs/conservation-des-donnees.md). Durées en jours,
 * appliquées chaque nuit par RetentionService. Les données financières d'une organisation sont
 * conservées tant qu'elle existe : elles ne sont effacées qu'à sa suppression.
 */
export const RETENTION_DAYS = {
  /** Sessions expirées ou révoquées (journal de connexion). */
  sessions: 30,
  /** Jetons d'email (confirmation d'adresse, mot de passe oublié) expirés ou utilisés. */
  userTokens: 7,
  /** Invitations acceptées, refusées, révoquées ou expirées. */
  invitations: 90,
  /** Notifications lues. */
  readNotifications: 90,
  /** Toute notification, lue ou non. */
  notifications: 365,
  /** Comptes jamais confirmés et sans organisation. */
  unverifiedUsers: 30,
  /** Imports jamais confirmés : leurs lignes (contenu du fichier) sont effacées. */
  abandonedImports: 30,
} as const;

export const daysAgo = (now: Date, days: number) => new Date(now.getTime() - days * 86_400_000);
