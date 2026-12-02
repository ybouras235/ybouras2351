import { type INestApplication } from '@nestjs/common';
import { type NotificationListDto, type NotificationPreferenceDto } from '@financepilot/contracts';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createOrganization,
  createTestApp,
  lastMail,
  resetState,
  signUp,
} from '../../../test/helpers/create-test-app';
import { testEnv } from '../../../test/test-env';
import { todayIn } from '../../common/dates/business-date';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { BudgetsService } from '../budgets/budgets.service';
import { ForecastService } from '../forecast/forecast.service';
import { ReceivablesService } from '../receivables/receivables.service';
import { AlertsService } from './alerts.service';
import { NotificationsService } from './notifications.service';

type Client = Awaited<ReturnType<typeof signUp>>['client'];
const today = todayIn('Africa/Casablanca');
const shift = (days: number) => {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

const list = async (client: Client, query = '') =>
  (await client.get(`/api/v1/notifications${query}`).expect(200)).body as NotificationListDto;

describe('Sprint 10 — notifications', () => {
  let app: INestApplication;
  let owner: Client;
  let orgId: string;
  const base = () => `/api/v1/orgs/${orgId}`;

  const invite = async (email: string, role: string) => {
    await owner.post(`${base()}/invitations`).send({ email, role }).expect(201);
    return (await lastMail(app, email, 'invitation')).token;
  };

  beforeAll(async () => {
    app = await createTestApp(testEnv());
  });
  beforeEach(async () => {
    await resetState(app);
    ({ client: owner } = await signUp(app, 'owner@atlas.test', { fullName: '[DEMO] Salma' }));
    orgId = await createOrganization(owner);
  });
  afterAll(async () => {
    await app.close();
  });

  describe('activité du compte', () => {
    it('notifie invitation, arrivée, changement de rôle et retrait, sans fuite entre utilisateurs', async () => {
      const { client: karim } = await signUp(app, 'karim@atlas.test', {
        fullName: '[DEMO] Karim',
      });
      const token = await invite('karim@atlas.test', 'VIEWER');

      // Déjà inscrit : l'invitation apparaît dans ses notifications, sans organisation ni lien.
      const invited = await list(karim);
      expect(invited.items).toHaveLength(1);
      expect(invited.items[0]).toMatchObject({
        type: 'INVITATION_RECEIVED',
        organization: null,
        link: null,
        params: { inviter: '[DEMO] Salma', role: 'VIEWER' },
      });

      await karim.post('/api/v1/invitations/accept').send({ token }).expect(200);
      const ownerList = await list(owner);
      expect(ownerList.items.map((n) => n.type)).toEqual(['MEMBER_JOINED']);
      expect(ownerList.items[0]?.organization?.id).toBe(orgId);

      const members = (await owner.get(`${base()}/members`).expect(200)).body as {
        id: string;
        email: string;
      }[];
      const karimMember = members.find((m) => m.email === 'karim@atlas.test');
      await owner
        .patch(`${base()}/members/${karimMember?.id}`)
        .send({ role: 'ANALYST' })
        .expect(200);
      const changed = (await list(karim)).items[0];
      expect(changed).toMatchObject({
        type: 'ROLE_CHANGED',
        params: { role: 'ANALYST', previousRole: 'VIEWER', actor: '[DEMO] Salma' },
      });
      // Événement de sécurité : envoyé par email par défaut, dans la langue du destinataire.
      const mail = await lastMail(app, 'karim@atlas.test', 'notifications');
      expect(mail.params.items[0]?.title).toBe('Votre rôle a changé');
      expect(mail.params.items[0]?.link).toMatch(new RegExp(`/fr/o/${orgId}/dashboard$`));

      await owner.delete(`${base()}/members/${karimMember?.id}`).expect(204);
      const after = await list(karim);
      // Les notifications de l'organisation ne sont plus visibles ; le retrait l'est.
      expect(after.items.map((n) => n.type)).toEqual(['MEMBER_REMOVED', 'INVITATION_RECEIVED']);
      expect(after.items[0]?.params).toMatchObject({
        organization: '[DEMO] Atlas Distribution SARL',
      });
    });

    it('n’envoie pas d’email pour une action sur soi-même', async () => {
      const members = (await owner.get(`${base()}/members`).expect(200)).body as { id: string }[];
      await owner.patch(`${base()}/members/${members[0]?.id}`).send({ role: 'OWNER' }).expect(200);
      expect((await list(owner)).items).toHaveLength(0);
    });
  });

  describe('lecture', () => {
    it('compte, pagine et marque comme lu ; une notification d’autrui reste introuvable', async () => {
      const { client: other, userId: otherId } = await signUp(app, 'other@rif.test');
      const prisma = app.get(PrismaService);
      const ownerId = (
        await prisma.user.findUniqueOrThrow({ where: { email: 'owner@atlas.test' } })
      ).id;
      const notifications = app.get(NotificationsService);
      await notifications.notify(
        [1, 2, 3].map((i) => ({
          userId: ownerId,
          organizationId: orgId,
          type: 'DATA_EXPORTED' as const,
          params: { actor: `[DEMO] ${i}` },
          dedupeKey: `test:${i}`,
        })),
      );
      // Clé de déduplication : rejouer la même alerte ne crée rien.
      expect(
        await notifications.notify([
          {
            userId: ownerId,
            organizationId: orgId,
            type: 'DATA_EXPORTED',
            params: { actor: '[DEMO] 1' },
            dedupeKey: 'test:1',
          },
        ]),
      ).toBe(0);
      await notifications.notify([
        { userId: otherId, organizationId: null, type: 'DATA_EXPORTED', params: { actor: 'x' } },
      ]);

      expect((await owner.get('/api/v1/notifications/unread-count').expect(200)).body).toEqual({
        count: 3,
      });
      const page1 = await list(owner, '?limit=2');
      expect(page1.items.map((n) => n.params)).toEqual([
        { actor: '[DEMO] 3' },
        { actor: '[DEMO] 2' },
      ]);
      expect(page1.unreadCount).toBe(3);
      const page2 = await list(owner, `?limit=2&cursor=${page1.nextCursor}`);
      expect(page2.items.map((n) => n.params)).toEqual([{ actor: '[DEMO] 1' }]);
      expect(page2.nextCursor).toBeNull();

      const first = page1.items[0]?.id;
      await owner.post(`/api/v1/notifications/${first}/read`).expect(204);
      expect((await list(owner, '?unread=true')).items).toHaveLength(2);

      await other.post(`/api/v1/notifications/${page1.items[1]?.id}/read`).expect(404);
      await owner.post('/api/v1/notifications/read-all').expect(204);
      expect((await list(owner)).unreadCount).toBe(0);
      expect((await list(other)).unreadCount).toBe(1);
    });
  });

  describe('préférences', () => {
    it('applique les valeurs par défaut et ignore les types non modifiables', async () => {
      const prefs = (await owner.get('/api/v1/notifications/preferences').expect(200))
        .body as NotificationPreferenceDto[];
      expect(prefs.find((p) => p.type === 'INVOICE_OVERDUE')).toEqual({
        type: 'INVOICE_OVERDUE',
        policy: 'on',
        email: true,
      });
      const updated = (
        await owner
          .put('/api/v1/notifications/preferences')
          .send({
            preferences: [
              { type: 'INVOICE_OVERDUE', email: false },
              { type: 'MEMBER_JOINED', email: true },
              { type: 'ORG_DELETION_SCHEDULED', email: false },
            ],
          })
          .expect(200)
      ).body as NotificationPreferenceDto[];
      const byType = new Map(updated.map((p) => [p.type, p.email]));
      expect(byType.get('INVOICE_OVERDUE')).toBe(false);
      expect(byType.get('MEMBER_JOINED')).toBe(true);
      expect(byType.get('ORG_DELETION_SCHEDULED')).toBe(true);
      await owner
        .put('/api/v1/notifications/preferences')
        .send({ preferences: [{ type: 'NOPE', email: true }] })
        .expect(400);
    });
  });

  describe('alertes quotidiennes', () => {
    it('signale retards, échéances proches et trésorerie faible, une seule fois, par permission', async () => {
      const post = async (path: string, body: Record<string, unknown>) =>
        (await owner.post(`${base()}${path}`).send(body).expect(201)).body as { id: string };
      const issue = async (body: Record<string, unknown>) => {
        const doc = await post('/documents', { currency: 'MAD', taxRate: '20', ...body });
        await owner.post(`${base()}/documents/${doc.id}/issue`).expect(200);
      };
      await post('/accounts', {
        name: 'Banque',
        type: 'BANK',
        currency: 'MAD',
        openingBalance: '1000',
        openingBalanceDate: '2025-01-01',
      });
      await owner.patch(base()).send({ lowCashThreshold: '5000' }).expect(200);
      const customer = (await post('/counterparties', { kind: 'CUSTOMER', name: 'Client Atlas' }))
        .id;
      const supplier = (
        await post('/counterparties', { kind: 'SUPPLIER', name: 'Fournisseur Rif' })
      ).id;
      await issue({
        counterpartyId: customer,
        kind: 'INVOICE',
        reference: 'F-RETARD',
        issueDate: shift(-30),
        dueDate: shift(-3),
        subtotal: '1000',
      });
      await issue({
        counterpartyId: customer,
        kind: 'INVOICE',
        reference: 'F-ANCIENNE',
        issueDate: shift(-90),
        dueDate: shift(-60),
        subtotal: '1000',
      }); // hors fenêtre : déjà visible dans la balance âgée, pas de nouvelle alerte
      await issue({
        counterpartyId: supplier,
        kind: 'BILL',
        reference: 'A-PROCHE',
        issueDate: shift(-10),
        dueDate: shift(2),
        subtotal: '500',
      });

      // Second destinataire : un lecteur, qui a les permissions de lecture concernées.
      const { client: viewer } = await signUp(app, 'viewer@atlas.test');
      const token = await invite('viewer@atlas.test', 'VIEWER');
      await viewer.post('/api/v1/invitations/accept').send({ token }).expect(200);
      await owner.post('/api/v1/notifications/read-all').expect(204);
      await viewer.post('/api/v1/notifications/read-all').expect(204);

      const alerts = new AlertsService(
        app.get(PrismaService),
        app.get(ReceivablesService),
        app.get(BudgetsService),
        app.get(ForecastService),
        app.get(NotificationsService),
      );
      const result = await alerts.scan();
      expect(result).toMatchObject({ organizations: 1, failed: 0 });
      expect(result.notifications).toBe(6); // 3 alertes × 2 membres

      const items = (await list(owner, '?unread=true')).items;
      expect(items.map((n) => n.type).sort()).toEqual([
        'BILL_DUE_SOON',
        'INVOICE_OVERDUE',
        'LOW_CASH',
      ]);
      expect(items.find((n) => n.type === 'INVOICE_OVERDUE')).toMatchObject({
        params: { reference: 'F-RETARD', daysPastDue: 3, remaining: '1200.00', currency: 'MAD' },
        link: `/o/${orgId}/receivables`,
      });
      expect(items.find((n) => n.type === 'BILL_DUE_SOON')?.params).toMatchObject({
        daysUntilDue: 2,
      });
      expect(items.find((n) => n.type === 'LOW_CASH')?.params).toMatchObject({
        currency: 'MAD',
        threshold: '5000.00',
      });
      expect((await list(viewer, '?unread=true')).items).toHaveLength(3);

      // Un seul email récapitulatif par destinataire.
      const mail = await lastMail(app, 'owner@atlas.test', 'notifications');
      expect(mail.params.items).toHaveLength(3);
      expect(mail.params.organizationName).toBe('[DEMO] Atlas Distribution SARL');

      // Le lendemain (même situation) : aucun doublon.
      expect((await alerts.scan()).notifications).toBe(0);
    });
  });
});
