import { type INestApplication } from '@nestjs/common';
import { type NotificationListDto, type OrganizationDto } from '@financepilot/contracts';
import JSZip from 'jszip';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createOrganization,
  createTestApp,
  lastMail,
  PASSWORD,
  resetState,
  signUp,
} from '../../../test/helpers/create-test-app';
import { testEnv } from '../../../test/test-env';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OrganizationDataService } from './organization-data.service';
import { RetentionService } from './retention.service';

type Client = Awaited<ReturnType<typeof signUp>>['client'];
const DAY = 86_400_000;

const binary = (
  res: { on: (e: string, cb: (c?: Buffer) => void) => void },
  cb: (e: null, b: Buffer) => void,
) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk) => chunk && chunks.push(chunk));
  res.on('end', () => {
    cb(null, Buffer.concat(chunks));
  });
};

describe('Sprint 10 — export, suppression et conservation des données', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: Client;
  let orgId: string;
  const base = () => `/api/v1/orgs/${orgId}`;

  /** Organisation avec des données protégées par triggers : transaction validée, facture émise. */
  const seed = async (client: Client, id: string) => {
    const path = `/api/v1/orgs/${id}`;
    const account = (
      await client
        .post(`${path}/accounts`)
        .send({
          name: 'Banque',
          type: 'BANK',
          currency: 'MAD',
          openingBalance: '1000',
          openingBalanceDate: '2026-01-01',
        })
        .expect(201)
    ).body as { id: string };
    const tx = (
      await client
        .post(`${path}/transactions`)
        .send({
          accountId: account.id,
          type: 'EXPENSE',
          date: '2026-02-01',
          amount: '150.25',
          currency: 'MAD',
          description: '[DEMO] Fournitures',
        })
        .expect(201)
    ).body as { id: string };
    await client.post(`${path}/transactions/${tx.id}/validate`).expect(200);
    const customer = (
      await client
        .post(`${path}/counterparties`)
        .send({ kind: 'CUSTOMER', name: '[DEMO] Client' })
        .expect(201)
    ).body as { id: string };
    const doc = (
      await client
        .post(`${path}/documents`)
        .send({
          kind: 'INVOICE',
          counterpartyId: customer.id,
          currency: 'MAD',
          taxRate: '20',
          issueDate: '2026-02-01',
          dueDate: '2026-03-01',
          subtotal: '1000',
        })
        .expect(201)
    ).body as { id: string };
    await client.post(`${path}/documents/${doc.id}/issue`).expect(200);
    await client
      .post(`${path}/documents/${doc.id}/payments`)
      .send({ accountId: account.id, date: '2026-02-15', amount: '600' })
      .expect(201);
    await client
      .post(`${path}/budgets`)
      .send({ name: 'Budget', periodicity: 'MONTHLY', startDate: '2026-01-01' })
      .expect(201);
  };

  beforeAll(async () => {
    app = await createTestApp(testEnv());
    prisma = app.get(PrismaService);
  });
  beforeEach(async () => {
    await resetState(app);
    ({ client: owner } = await signUp(app, 'owner@atlas.test', { fullName: '[DEMO] Salma' }));
    orgId = await createOrganization(owner);
  });
  afterAll(async () => {
    await app.close();
  });

  const join = async (email: string, role: string) => {
    const { client } = await signUp(app, email);
    await owner.post(`${base()}/invitations`).send({ email, role }).expect(201);
    const { token } = await lastMail(app, email, 'invitation');
    await client.post('/api/v1/invitations/accept').send({ token }).expect(200);
    return client;
  };

  describe('export', () => {
    it('produit une archive ZIP complète, sans secrets, et prévient les autres administrateurs', async () => {
      await seed(owner, orgId);
      const admin = await join('admin@atlas.test', 'ADMIN');
      await owner.post(`${base()}/invitations`).send({ email: 'x@rif.test', role: 'VIEWER' });

      const response = await owner
        .get(`${base()}/data-export`)
        .buffer(true)
        .parse(binary)
        .expect(200);
      expect(response.headers['content-type']).toBe('application/zip');
      expect(response.headers['content-disposition']).toMatch(
        /^attachment; filename="financepilot-export-\d{4}-\d{2}-\d{2}\.zip"$/,
      );

      const zip = await JSZip.loadAsync(response.body as Buffer);
      const read = async <T>(name: string) =>
        JSON.parse((await zip.file(`${name}.json`)?.async('string')) ?? 'null') as T;
      expect(Object.keys(zip.files).sort()).toEqual(
        [
          'LISEZMOI.txt',
          'export.json',
          'organisation.json',
          'membres.json',
          'invitations.json',
          'comptes.json',
          'categories.json',
          'taux-de-change.json',
          'tiers.json',
          'documents.json',
          'paiements.json',
          'transactions.json',
          'budgets.json',
          'lignes-budgetaires.json',
          'imports.json',
          'journal-audit.json',
        ].sort(),
      );
      const transactions = await read<{ amount: string; status: string }[]>('transactions');
      // Montants exacts en chaînes décimales.
      expect(transactions).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ amount: '150.25', status: 'VALIDATED' }),
        ]),
      );
      expect(await read<{ email: string; role: string }[]>('membres')).toEqual([
        expect.objectContaining({ email: 'owner@atlas.test', role: 'OWNER' }),
        expect.objectContaining({ email: 'admin@atlas.test', role: 'ADMIN' }),
      ]);
      const everything = (
        await Promise.all(Object.values(zip.files).map((f) => f.async('string')))
      ).join('\n');
      expect(everything).not.toMatch(/passwordHash|password_hash|tokenHash|token_hash|\$argon2/);

      const notified = (await admin.get('/api/v1/notifications').expect(200))
        .body as NotificationListDto;
      expect(notified.items[0]).toMatchObject({
        type: 'DATA_EXPORTED',
        params: { actor: '[DEMO] Salma' },
      });
      const audit = await prisma.auditLog.findFirst({ where: { action: 'organization.exported' } });
      expect(audit?.organizationId).toBe(orgId);
    });
  });

  describe('suppression', () => {
    it('exige le nom de l’organisation et le mot de passe, puis programme et annule', async () => {
      const viewer = await join('viewer@atlas.test', 'VIEWER');
      await owner
        .post(`${base()}/deletion`)
        .send({ confirmName: 'Autre', password: PASSWORD })
        .expect(422)
        .expect((r) => {
          expect(r.body.code).toBe('CONFIRMATION_MISMATCH');
        });
      await owner
        .post(`${base()}/deletion`)
        .send({ confirmName: '[DEMO] Atlas Distribution SARL', password: 'mauvais' })
        .expect(422)
        .expect((r) => {
          expect(r.body.code).toBe('INVALID_PASSWORD');
        });

      const before = Date.now();
      const scheduled = (
        await owner
          .post(`${base()}/deletion`)
          .send({ confirmName: '  [demo] atlas distribution sarl ', password: PASSWORD })
          .expect(200)
      ).body as OrganizationDto;
      const due = new Date(scheduled.deletionScheduledFor ?? 0).getTime();
      expect(due - before).toBeGreaterThanOrEqual(30 * DAY - 1_000);
      expect(due - before).toBeLessThan(30 * DAY + 60_000);
      await owner
        .post(`${base()}/deletion`)
        .send({ confirmName: '[DEMO] Atlas Distribution SARL', password: PASSWORD })
        .expect(409);

      // Tous les membres sont prévenus, par email même s'ils l'ont désactivé (événement essentiel).
      const viewerList = (await viewer.get('/api/v1/notifications').expect(200))
        .body as NotificationListDto;
      expect(viewerList.items[0]?.type).toBe('ORG_DELETION_SCHEDULED');
      const mail = await lastMail(app, 'viewer@atlas.test', 'notifications');
      expect(mail.params.items[0]?.title).toBe(
        'Suppression programmée : [DEMO] Atlas Distribution SARL',
      );
      // L'organisation reste utilisable pendant le délai de grâce.
      await viewer.get(`${base()}/accounts`).expect(200);
      await viewer.delete(`${base()}/deletion`).expect(403);

      const cancelled = (await owner.delete(`${base()}/deletion`).expect(200))
        .body as OrganizationDto;
      expect(cancelled.deletionScheduledFor).toBeNull();
      await owner.delete(`${base()}/deletion`).expect(409);
      const actions = (
        await prisma.auditLog.findMany({ where: { organizationId: orgId }, orderBy: { id: 'asc' } })
      ).map((l) => l.action);
      expect(actions).toEqual(
        expect.arrayContaining([
          'organization.deletion_scheduled',
          'organization.deletion_cancelled',
        ]),
      );
    });

    it('efface définitivement l’organisation à l’échéance, sans toucher aux autres', async () => {
      await seed(owner, orgId);
      const otherOrg = await createOrganization(owner, '[DEMO] Rif Négoce');
      await seed(owner, otherOrg);
      const member = await join('viewer@atlas.test', 'VIEWER');
      await owner
        .post(`${base()}/deletion`)
        .send({ confirmName: '[DEMO] Atlas Distribution SARL', password: PASSWORD })
        .expect(200);

      const data = app.get(OrganizationDataService);
      // Avant l'échéance : rien n'est effacé.
      expect(await data.purgeDue(new Date())).toBe(0);

      // Les protections restent actives hors purge.
      await expect(
        prisma.transaction.deleteMany({ where: { organizationId: orgId } }),
      ).rejects.toThrow(/suppression interdite/);
      await expect(
        prisma.auditLog.deleteMany({ where: { organizationId: orgId } }),
      ).rejects.toThrow(/ajout seul/);

      expect(await data.purgeDue(new Date(Date.now() + 31 * DAY))).toBe(1);

      expect(await prisma.organization.findUnique({ where: { id: orgId } })).toBeNull();
      for (const count of [
        prisma.transaction.count({ where: { organizationId: orgId } }),
        prisma.document.count({ where: { organizationId: orgId } }),
        prisma.payment.count({ where: { organizationId: orgId } }),
        prisma.organizationMember.count({ where: { organizationId: orgId } }),
        prisma.notification.count({ where: { organizationId: orgId } }),
        prisma.auditLog.count({ where: { organizationId: orgId } }),
      ]) {
        expect(await count).toBe(0);
      }
      // L'autre organisation est intacte ; la purge laisse une trace minimale hors organisation.
      // Une dépense validée et le paiement de la facture.
      expect(await prisma.transaction.count({ where: { organizationId: otherOrg } })).toBe(2);
      expect(await prisma.auditLog.count({ where: { organizationId: otherOrg } })).toBeGreaterThan(
        0,
      );
      const trace = await prisma.auditLog.findFirst({ where: { action: 'organization.purged' } });
      expect(trace).toMatchObject({ organizationId: null, entityId: orgId });
      expect(JSON.stringify(trace?.after)).not.toContain('Atlas');

      // Les comptes utilisateurs ne sont pas supprimés avec l'organisation.
      await member.get('/api/v1/auth/me').expect(200);
      await member.get(base()).expect(404);
    });
  });

  describe('conservation', () => {
    it('applique les durées de conservation sans toucher aux données récentes', async () => {
      const now = new Date();
      const old = new Date(now.getTime() - 400 * DAY);
      const ownerId = (
        await prisma.user.findUniqueOrThrow({ where: { email: 'owner@atlas.test' } })
      ).id;
      await prisma.session.create({
        data: { userId: ownerId, tokenHash: 'old', expiresAt: old, createdAt: old },
      });
      await prisma.user.create({
        data: {
          email: 'jamais-confirme@atlas.test',
          passwordHash: 'x',
          fullName: '[DEMO] Inconnu',
          createdAt: old,
        },
      });
      const recentUnverified = await prisma.user.create({
        data: { email: 'recent@atlas.test', passwordHash: 'x', fullName: '[DEMO] Récent' },
      });
      await prisma.notification.createMany({
        data: [
          { userId: ownerId, type: 'DATA_EXPORTED', params: {}, readAt: old, createdAt: old },
          { userId: ownerId, type: 'DATA_EXPORTED', params: {}, createdAt: old },
          { userId: ownerId, type: 'DATA_EXPORTED', params: {} },
        ],
      });
      await prisma.invitation.create({
        data: {
          organizationId: orgId,
          email: 'ancienne@atlas.test',
          role: 'VIEWER',
          tokenHash: 'old-invitation',
          expiresAt: old,
          createdAt: old,
        },
      });
      const stale = await prisma.importBatch.create({
        data: {
          organizationId: orgId,
          fileName: 'releve.csv',
          format: 'CSV',
          headers: [],
          rowCount: 1,
          createdAt: old,
        },
      });
      await prisma.importRow.create({
        data: { organizationId: orgId, batchId: stale.id, rowNumber: 1, raw: { a: '1' } },
      });

      const result = await app.get(RetentionService).run(now);
      expect(result).toMatchObject({
        organizations: 0,
        sessions: 1,
        invitations: 1,
        notifications: 2,
        unverifiedUsers: 1,
        abandonedImports: 1,
      });
      expect(await prisma.user.findUnique({ where: { id: recentUnverified.id } })).not.toBeNull();
      expect(await prisma.notification.count()).toBe(1);
      expect(await prisma.importRow.count()).toBe(0);
      expect((await prisma.importBatch.findUniqueOrThrow({ where: { id: stale.id } })).status).toBe(
        'CANCELLED',
      );
      // La session courante du propriétaire est intacte.
      await owner.get('/api/v1/auth/me').expect(200);
    });
  });
});
