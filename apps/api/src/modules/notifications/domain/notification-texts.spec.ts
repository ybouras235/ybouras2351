import { NOTIFICATION_TYPES, type NotificationParams } from '@financepilot/contracts';
import { describe, expect, it } from 'vitest';
import { renderNotification } from './notification-texts';

const SAMPLES: NotificationParams = {
  INVOICE_OVERDUE: {
    reference: 'F-1',
    counterparty: 'Client',
    remaining: '1200.50',
    currency: 'MAD',
    dueDate: '2026-11-29',
    daysPastDue: 3,
  },
  BILL_DUE_SOON: {
    reference: null,
    counterparty: null,
    remaining: '10',
    currency: 'EUR',
    dueDate: '2026-12-04',
    daysUntilDue: 0,
  },
  BUDGET_EXCEEDED: {
    budget: 'B',
    category: 'Loyer',
    actual: '120',
    budgeted: '100',
    currency: 'MAD',
    periodStart: '2026-12-01',
    periodEnd: '2026-12-31',
    ratio: '1.2',
  },
  BUDGET_WARNING: {
    budget: 'B',
    category: 'Loyer',
    actual: '95',
    budgeted: '100',
    currency: 'MAD',
    periodStart: '2026-12-01',
    periodEnd: '2026-12-31',
    ratio: null,
  },
  LOW_CASH: { date: '2026-12-15', minBalance: '-50', currency: 'MAD', threshold: '5000' },
  INVITATION_RECEIVED: { organization: 'Atlas', inviter: 'Salma', role: 'VIEWER' },
  MEMBER_JOINED: { member: 'Karim', role: 'ANALYST' },
  ROLE_CHANGED: { role: 'ADMIN', previousRole: 'VIEWER', actor: 'Salma' },
  MEMBER_REMOVED: { organization: 'Atlas', actor: 'Salma' },
  DATA_EXPORTED: { actor: 'Salma' },
  ORG_DELETION_SCHEDULED: {
    organization: 'Atlas',
    date: '2027-01-01T10:00:00.000Z',
    actor: 'Salma',
  },
  ORG_DELETION_CANCELLED: { organization: 'Atlas', actor: 'Salma' },
};

describe('renderNotification', () => {
  it.each(['fr', 'en', 'ar'] as const)('rend chaque type en %s', (locale) => {
    for (const type of NOTIFICATION_TYPES) {
      const text = renderNotification(locale, type, SAMPLES[type] as never);
      expect(text.title.length).toBeGreaterThan(0);
      expect(text.body).not.toMatch(/undefined|NaN|\[object/);
    }
  });

  it('formate montants, dates, pourcentages et rôles', () => {
    expect(renderNotification('fr', 'INVOICE_OVERDUE', SAMPLES.INVOICE_OVERDUE)).toEqual({
      title: 'Facture client en retard : F-1',
      body: expect.stringMatching(
        /Client — 1\s200,50\sMAD restant dû, échue depuis 3 jour\(s\) \(29 novembre 2026\)\./,
      ),
    });
    expect(renderNotification('fr', 'BUDGET_EXCEEDED', SAMPLES.BUDGET_EXCEEDED).body).toMatch(
      /120\s%/,
    );
    expect(renderNotification('en', 'ROLE_CHANGED', SAMPLES.ROLE_CHANGED).body).toBe(
      'Salma changed your role: Viewer → Admin.',
    );
    expect(renderNotification('ar', 'MEMBER_JOINED', SAMPLES.MEMBER_JOINED).body).toContain(
      'المحلل',
    );
  });
});

describe('renderNotification en arabe', () => {
  it('isole montants et noms pour garder leur ordre dans la phrase', () => {
    const body = renderNotification('ar', 'LOW_CASH', {
      date: '2026-12-24',
      minBalance: '-8420.5',
      currency: 'MAD',
      threshold: null,
    }).body;
    // ar-MA place lui-même une marque de direction avant le signe : le tout reste isolé.
    expect(body).toMatch(/\u2068[^\u2069]*-8[^\u2069]*MAD\u2069/);
    const joined = renderNotification('ar', 'MEMBER_JOINED', {
      member: '[DEMO] Karim',
      role: 'VIEWER',
    });
    expect(joined.body).toContain(
      `${String.fromCharCode(0x2068)}[DEMO] Karim${String.fromCharCode(0x2069)}`,
    );
    // Pas d'isolats en français : texte d'email inchangé.
    expect(
      renderNotification('fr', 'MEMBER_JOINED', { member: 'Karim', role: 'VIEWER' }).body,
    ).toBe("Karim a rejoint l'organisation avec le rôle Lecteur.");
  });
});
