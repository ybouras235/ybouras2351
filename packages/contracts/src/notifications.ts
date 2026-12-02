import { z } from 'zod';
import { type Role } from './enums.js';

/** Types de notifications (CDC §4.18). */
export const NOTIFICATION_TYPES = [
  'INVOICE_OVERDUE',
  'BILL_DUE_SOON',
  'BUDGET_EXCEEDED',
  'BUDGET_WARNING',
  'LOW_CASH',
  'INVITATION_RECEIVED',
  'MEMBER_JOINED',
  'ROLE_CHANGED',
  'MEMBER_REMOVED',
  'DATA_EXPORTED',
  'ORG_DELETION_SCHEDULED',
  'ORG_DELETION_CANCELLED',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/**
 * Envoi par email de chaque type :
 * - `on` / `off` : valeur par défaut, modifiable par l'utilisateur ;
 * - `always` : événement essentiel, toujours envoyé (suppression d'une organisation) ;
 * - `never` : jamais par email (l'invitation a déjà son propre email).
 */
export type EmailPolicy = 'on' | 'off' | 'always' | 'never';

export const NOTIFICATION_EMAIL_POLICY: Record<NotificationType, EmailPolicy> = {
  INVOICE_OVERDUE: 'on',
  BILL_DUE_SOON: 'on',
  BUDGET_EXCEEDED: 'on',
  BUDGET_WARNING: 'off',
  LOW_CASH: 'on',
  INVITATION_RECEIVED: 'never',
  MEMBER_JOINED: 'off',
  ROLE_CHANGED: 'on',
  MEMBER_REMOVED: 'on',
  DATA_EXPORTED: 'on',
  ORG_DELETION_SCHEDULED: 'always',
  ORG_DELETION_CANCELLED: 'always',
};

/** Faut-il envoyer un email, compte tenu du choix enregistré (undefined = aucun choix) ? */
export function wantsEmail(type: NotificationType, choice: boolean | undefined): boolean {
  const policy = NOTIFICATION_EMAIL_POLICY[type];
  if (policy === 'always') return true;
  if (policy === 'never') return false;
  return choice ?? policy === 'on';
}

/** Paramètres de chaque type : le texte est rendu dans la langue du lecteur. */
export interface NotificationParams {
  INVOICE_OVERDUE: {
    reference: string | null;
    counterparty: string | null;
    remaining: string;
    currency: string;
    dueDate: string;
    daysPastDue: number;
  };
  BILL_DUE_SOON: {
    reference: string | null;
    counterparty: string | null;
    remaining: string;
    currency: string;
    dueDate: string;
    daysUntilDue: number;
  };
  BUDGET_EXCEEDED: BudgetNotificationParams;
  BUDGET_WARNING: BudgetNotificationParams;
  LOW_CASH: { date: string; minBalance: string; currency: string; threshold: string | null };
  INVITATION_RECEIVED: { organization: string; inviter: string; role: Role };
  MEMBER_JOINED: { member: string; role: Role };
  ROLE_CHANGED: { role: Role; previousRole: Role; actor: string };
  MEMBER_REMOVED: { organization: string; actor: string };
  DATA_EXPORTED: { actor: string };
  ORG_DELETION_SCHEDULED: { organization: string; date: string; actor: string };
  ORG_DELETION_CANCELLED: { organization: string; actor: string };
}

export interface BudgetNotificationParams {
  budget: string;
  category: string;
  actual: string;
  budgeted: string;
  currency: string;
  periodStart: string;
  periodEnd: string;
  /** Réel ÷ budget, en fraction (« 1.12 » = 112 %), null si budget nul. */
  ratio: string | null;
}

export type NotificationDto = {
  [T in NotificationType]: {
    id: string;
    type: T;
    params: NotificationParams[T];
    /** Chemin de l'application, sans la langue (ex. « /o/<id>/receivables »). */
    link: string | null;
    organization: { id: string; name: string } | null;
    readAt: string | null;
    createdAt: string;
  };
}[NotificationType];

export interface NotificationListDto {
  items: NotificationDto[];
  nextCursor: string | null;
  unreadCount: number;
}

export const listNotificationsQuerySchema = z.object({
  unread: z
    .enum(['true', 'false'])
    .optional()
    .transform((v) => v === 'true'),
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export interface NotificationPreferenceDto {
  type: NotificationType;
  policy: EmailPolicy;
  email: boolean;
}

export const updateNotificationPreferencesSchema = z.object({
  preferences: z
    .array(z.object({ type: z.enum(NOTIFICATION_TYPES), email: z.boolean() }))
    .max(NOTIFICATION_TYPES.length),
});
export type UpdateNotificationPreferencesInput = z.input<
  typeof updateNotificationPreferencesSchema
>;
