import { describe, expect, it } from 'vitest';
import {
  listNotificationsQuerySchema,
  NOTIFICATION_EMAIL_POLICY,
  NOTIFICATION_TYPES,
  updateNotificationPreferencesSchema,
  wantsEmail,
} from './notifications.js';

describe('notifications', () => {
  it('définit une politique d’email pour chaque type', () => {
    expect(Object.keys(NOTIFICATION_EMAIL_POLICY).sort()).toEqual([...NOTIFICATION_TYPES].sort());
  });

  it('applique la valeur par défaut puis le choix de l’utilisateur', () => {
    expect(wantsEmail('INVOICE_OVERDUE', undefined)).toBe(true);
    expect(wantsEmail('INVOICE_OVERDUE', false)).toBe(false);
    expect(wantsEmail('MEMBER_JOINED', undefined)).toBe(false);
    expect(wantsEmail('MEMBER_JOINED', true)).toBe(true);
  });

  it('ignore le choix pour les événements essentiels et les invitations', () => {
    expect(wantsEmail('ORG_DELETION_SCHEDULED', false)).toBe(true);
    expect(wantsEmail('INVITATION_RECEIVED', true)).toBe(false);
  });

  it('valide la liste et les préférences', () => {
    expect(listNotificationsQuerySchema.parse({})).toEqual({ unread: false, limit: 20 });
    expect(listNotificationsQuerySchema.parse({ unread: 'true', limit: '5' })).toMatchObject({
      unread: true,
      limit: 5,
    });
    expect(() => listNotificationsQuerySchema.parse({ limit: '500' })).toThrow();
    expect(
      updateNotificationPreferencesSchema.safeParse({
        preferences: [{ type: 'NOPE', email: true }],
      }).success,
    ).toBe(false);
  });
});
