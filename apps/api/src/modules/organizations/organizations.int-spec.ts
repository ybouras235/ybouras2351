import { type INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  browser,
  createOrganization,
  createTestApp,
  lastMail,
  PASSWORD,
  resetState,
  signUp,
} from '../../../test/helpers/create-test-app';
import { testEnv } from '../../../test/test-env';
import { PrismaService } from '../../infra/prisma/prisma.service';

type Client = Awaited<ReturnType<typeof signUp>>['client'];

describe('Organisations, membres et invitations', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp(testEnv());
    prisma = app.get(PrismaService);
  });
  beforeEach(async () => {
    await resetState(app);
  });
  afterAll(async () => {
    await app.close();
  });

  /** Invite une personne et lui fait accepter l'invitation ; renvoie son client connecté. */
  async function addMember(
    owner: Client,
    orgId: string,
    email: string,
    role: string,
  ): Promise<Client> {
    await owner.post(`/api/v1/orgs/${orgId}/invitations`).send({ email, role }).expect(201);
    const { token } = await lastMail(app, email, 'invitation');
    const { client } = await signUp(app, email, { verify: false });
    await client.post('/api/v1/invitations/accept').send({ token }).expect(200);
    return client;
  }

  async function memberId(client: Client, orgId: string, email: string): Promise<string> {
    const members = (await client.get(`/api/v1/orgs/${orgId}/members`).expect(200)).body as {
      id: string;
      email: string;
    }[];
    const found = members.find((m) => m.email === email);
    if (!found) throw new Error(`${email} n'est pas membre`);
    return found.id;
  }

  describe('création et paramètres', () => {
    it('exige une adresse email vérifiée', async () => {
      const { client } = await signUp(app, 'owner@atlas.test', { verify: false });
      const response = await client
        .post('/api/v1/orgs')
        .send({ legalName: '[DEMO] Atlas' })
        .expect(403);
      expect(response.body).toMatchObject({ code: 'EMAIL_NOT_VERIFIED' });
    });

    it('crée l’organisation avec les valeurs par défaut marocaines ; le créateur est Owner', async () => {
      const { client } = await signUp(app, 'owner@atlas.test');
      const created = await client
        .post('/api/v1/orgs')
        .send({ legalName: '[DEMO] Atlas SARL', tradeName: 'Atlas' })
        .expect(201);
      expect(created.body).toMatchObject({
        legalName: '[DEMO] Atlas SARL',
        tradeName: 'Atlas',
        countryCode: 'MA',
        baseCurrency: 'MAD',
        timezone: 'Africa/Casablanca',
        fiscalYearStartMonth: 1,
        myRole: 'OWNER',
      });
      const me = await client.get('/api/v1/auth/me').expect(200);
      expect((me.body as { memberships: unknown[] }).memberships).toEqual([
        {
          organizationId: (created.body as { id: string }).id,
          organizationName: 'Atlas',
          role: 'OWNER',
        },
      ]);
      await client.get('/api/v1/orgs').expect(200);
    });

    it('un utilisateur peut appartenir à plusieurs organisations avec des rôles différents', async () => {
      const { client: alice } = await signUp(app, 'alice@atlas.test');
      const { client: bob } = await signUp(app, 'bob@rif.test');
      const atlas = await createOrganization(alice, '[DEMO] Atlas');
      await createOrganization(bob, '[DEMO] Rif');
      await bob
        .post(`/api/v1/orgs/${atlas}/invitations`)
        .send({ email: 'x@y.test', role: 'VIEWER' })
        .expect(404);

      await alice
        .post(`/api/v1/orgs/${atlas}/invitations`)
        .send({ email: 'bob@rif.test', role: 'ANALYST' })
        .expect(201);
      const { token } = await lastMail(app, 'bob@rif.test', 'invitation');
      await bob.post('/api/v1/invitations/accept').send({ token }).expect(200);

      const roles = (
        (await bob.get('/api/v1/auth/me').expect(200)).body as { memberships: { role: string }[] }
      ).memberships
        .map((m) => m.role)
        .sort();
      expect(roles).toEqual(['ANALYST', 'OWNER']);
    });

    it('l’Owner modifie les paramètres ; seuls les champs changés sont audités', async () => {
      const { client } = await signUp(app, 'owner@atlas.test');
      const orgId = await createOrganization(client);
      const updated = await client
        .patch(`/api/v1/orgs/${orgId}`)
        .send({
          industry: 'Distribution',
          fiscalYearStartMonth: 7,
          legalName: '[DEMO] Atlas Distribution SARL',
        })
        .expect(200);
      expect(updated.body).toMatchObject({ industry: 'Distribution', fiscalYearStartMonth: 7 });

      const log = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'organization.updated' },
      });
      expect(log.before).toEqual({ industry: null, fiscalYearStartMonth: 1 });
      expect(log.after).toEqual({ industry: 'Distribution', fiscalYearStartMonth: 7 });
      expect(log.organizationId).toBe(orgId);
    });

    it('refuse une valeur invalide', async () => {
      const { client } = await signUp(app, 'owner@atlas.test');
      const orgId = await createOrganization(client);
      await client.patch(`/api/v1/orgs/${orgId}`).send({ timezone: 'Mars/Olympus' }).expect(400);
    });
  });

  describe('permissions par rôle (appliquées côté serveur)', () => {
    it.each(['FINANCE_MANAGER', 'ACCOUNTANT', 'ANALYST', 'VIEWER'])(
      '%s ne peut ni modifier l’organisation ni gérer les membres',
      async (role) => {
        const { client: owner } = await signUp(app, 'owner@atlas.test');
        const orgId = await createOrganization(owner);
        const member = await addMember(owner, orgId, 'membre@atlas.test', role);

        await member.get(`/api/v1/orgs/${orgId}`).expect(200);
        await member.get(`/api/v1/orgs/${orgId}/members`).expect(200);
        const forbidden = await member
          .patch(`/api/v1/orgs/${orgId}`)
          .send({ industry: 'X' })
          .expect(403);
        expect(forbidden.body).toMatchObject({ code: 'FORBIDDEN' });
        await member
          .post(`/api/v1/orgs/${orgId}/invitations`)
          .send({ email: 'autre@atlas.test', role: 'VIEWER' })
          .expect(403);
      },
    );

    it('l’Admin gère l’organisation et les membres, sans toucher aux Owners', async () => {
      const { client: owner } = await signUp(app, 'owner@atlas.test');
      const orgId = await createOrganization(owner);
      const admin = await addMember(owner, orgId, 'admin@atlas.test', 'ADMIN');

      await admin.patch(`/api/v1/orgs/${orgId}`).send({ industry: 'Commerce' }).expect(200);
      await admin
        .post(`/api/v1/orgs/${orgId}/invitations`)
        .send({ email: 'c@atlas.test', role: 'ACCOUNTANT' })
        .expect(201);
      const reserved = await admin
        .post(`/api/v1/orgs/${orgId}/invitations`)
        .send({ email: 'o@atlas.test', role: 'OWNER' })
        .expect(403);
      expect(reserved.body).toMatchObject({ code: 'OWNER_ROLE_RESERVED' });

      const ownerId = await memberId(owner, orgId, 'owner@atlas.test');
      await admin
        .patch(`/api/v1/orgs/${orgId}/members/${ownerId}`)
        .send({ role: 'VIEWER' })
        .expect(403);
      await admin.delete(`/api/v1/orgs/${orgId}/members/${ownerId}`).expect(403);
    });
  });

  describe('gestion des rôles', () => {
    it('l’organisation garde toujours au moins un Owner', async () => {
      const { client: owner } = await signUp(app, 'owner@atlas.test');
      const orgId = await createOrganization(owner);
      const ownerId = await memberId(owner, orgId, 'owner@atlas.test');

      const demote = await owner
        .patch(`/api/v1/orgs/${orgId}/members/${ownerId}`)
        .send({ role: 'ADMIN' })
        .expect(409);
      expect(demote.body).toMatchObject({ code: 'LAST_OWNER' });
      await owner.post(`/api/v1/orgs/${orgId}/leave`).expect(409);

      await addMember(owner, orgId, 'coowner@atlas.test', 'OWNER');
      await owner
        .patch(`/api/v1/orgs/${orgId}/members/${ownerId}`)
        .send({ role: 'ADMIN' })
        .expect(200);
      const log = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'member.role_changed' },
      });
      expect(log.before).toMatchObject({ role: 'OWNER' });
      expect(log.after).toMatchObject({ role: 'ADMIN' });
    });

    it('deux rétrogradations simultanées ne peuvent pas supprimer tous les Owners', async () => {
      const { client: owner } = await signUp(app, 'owner@atlas.test');
      const orgId = await createOrganization(owner);
      await addMember(owner, orgId, 'coowner@atlas.test', 'OWNER');
      const ids = await Promise.all([
        memberId(owner, orgId, 'owner@atlas.test'),
        memberId(owner, orgId, 'coowner@atlas.test'),
      ]);
      const results = await Promise.all(
        ids.map((id) =>
          owner.patch(`/api/v1/orgs/${orgId}/members/${id}`).send({ role: 'VIEWER' }),
        ),
      );
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(
        await prisma.organizationMember.count({ where: { organizationId: orgId, role: 'OWNER' } }),
      ).toBe(1);
    });

    it('retire un membre, et un membre peut quitter l’organisation', async () => {
      const { client: owner } = await signUp(app, 'owner@atlas.test');
      const orgId = await createOrganization(owner);
      const viewer = await addMember(owner, orgId, 'viewer@atlas.test', 'VIEWER');
      await addMember(owner, orgId, 'analyst@atlas.test', 'ANALYST');

      await viewer.post(`/api/v1/orgs/${orgId}/leave`).expect(204);
      await viewer.get(`/api/v1/orgs/${orgId}`).expect(404);
      const analystId = await memberId(owner, orgId, 'analyst@atlas.test');
      await owner.delete(`/api/v1/orgs/${orgId}/members/${analystId}`).expect(204);
      expect(await prisma.organizationMember.count({ where: { organizationId: orgId } })).toBe(1);
    });

    it('un identifiant de membre d’une autre organisation donne 404', async () => {
      const { client: alice } = await signUp(app, 'alice@atlas.test');
      const { client: bob } = await signUp(app, 'bob@rif.test');
      const atlas = await createOrganization(alice);
      const rif = await createOrganization(bob, '[DEMO] Rif');
      const bobMemberId = await memberId(bob, rif, 'bob@rif.test');
      await alice
        .patch(`/api/v1/orgs/${atlas}/members/${bobMemberId}`)
        .send({ role: 'VIEWER' })
        .expect(404);
      await alice.delete(`/api/v1/orgs/${atlas}/members/${bobMemberId}`).expect(404);
    });
  });

  describe('invitations', () => {
    it('parcours complet : aperçu, acceptation, adresse vérifiée, audit', async () => {
      const { client: owner } = await signUp(app, 'owner@atlas.test', { fullName: '[DEMO] Karim' });
      const orgId = await createOrganization(owner, '[DEMO] Atlas');
      await owner
        .post(`/api/v1/orgs/${orgId}/invitations`)
        .send({ email: 'Compta@Atlas.test', role: 'ACCOUNTANT' })
        .expect(201);

      const mail = await lastMail(app, 'compta@atlas.test', 'invitation');
      expect(mail.params).toMatchObject({
        organizationName: '[DEMO] Atlas',
        inviterName: '[DEMO] Karim',
        roleLabel: 'Comptable',
      });
      expect(mail.params.link).toMatch(/\/fr\/invitation#token=/);

      const preview = await browser(app)
        .post('/api/v1/invitations/preview')
        .send({ token: mail.token })
        .expect(200);
      expect(preview.body).toMatchObject({
        organizationName: '[DEMO] Atlas',
        email: 'compta@atlas.test',
        role: 'ACCOUNTANT',
      });

      const pending = await owner.get(`/api/v1/orgs/${orgId}/invitations`).expect(200);
      expect(pending.body).toHaveLength(1);

      const { client: accountant, userId } = await signUp(app, 'compta@atlas.test', {
        verify: false,
      });
      const accepted = await accountant
        .post('/api/v1/invitations/accept')
        .send({ token: mail.token })
        .expect(200);
      expect(accepted.body).toEqual({ organizationId: orgId });
      expect(
        (await prisma.user.findUniqueOrThrow({ where: { id: userId } })).emailVerifiedAt,
      ).not.toBeNull();

      await accountant.post('/api/v1/invitations/accept').send({ token: mail.token }).expect(404);
      expect((await owner.get(`/api/v1/orgs/${orgId}/invitations`).expect(200)).body).toHaveLength(
        0,
      );
      const actions = (await prisma.auditLog.findMany({ where: { organizationId: orgId } })).map(
        (l) => l.action,
      );
      expect(actions).toEqual(
        expect.arrayContaining([
          'organization.created',
          'invitation.created',
          'invitation.accepted',
        ]),
      );
    });

    it('refuse l’acceptation par un compte dont l’adresse diffère', async () => {
      const { client: owner } = await signUp(app, 'owner@atlas.test');
      const orgId = await createOrganization(owner);
      await owner
        .post(`/api/v1/orgs/${orgId}/invitations`)
        .send({ email: 'prevu@atlas.test', role: 'VIEWER' })
        .expect(201);
      const { token } = await lastMail(app, 'prevu@atlas.test', 'invitation');
      const { client: other } = await signUp(app, 'autre@atlas.test');
      const response = await other.post('/api/v1/invitations/accept').send({ token }).expect(403);
      expect(response.body).toMatchObject({ code: 'INVITATION_EMAIL_MISMATCH' });
    });

    it('exige une connexion pour accepter, mais pas pour refuser', async () => {
      const { client: owner } = await signUp(app, 'owner@atlas.test');
      const orgId = await createOrganization(owner);
      await owner
        .post(`/api/v1/orgs/${orgId}/invitations`)
        .send({ email: 'x@atlas.test', role: 'VIEWER' })
        .expect(201);
      const { token } = await lastMail(app, 'x@atlas.test', 'invitation');
      await browser(app).post('/api/v1/invitations/accept').send({ token }).expect(401);
      await browser(app).post('/api/v1/invitations/decline').send({ token }).expect(204);
      await browser(app).post('/api/v1/invitations/preview').send({ token }).expect(404);
    });

    it('une nouvelle invitation remplace la précédente ; une invitation révoquée ou expirée est inutilisable', async () => {
      const { client: owner } = await signUp(app, 'owner@atlas.test');
      const orgId = await createOrganization(owner);
      await owner
        .post(`/api/v1/orgs/${orgId}/invitations`)
        .send({ email: 'x@atlas.test', role: 'VIEWER' })
        .expect(201);
      const first = await lastMail(app, 'x@atlas.test', 'invitation');
      const second = await owner
        .post(`/api/v1/orgs/${orgId}/invitations`)
        .send({ email: 'x@atlas.test', role: 'ANALYST' })
        .expect(201);
      await browser(app)
        .post('/api/v1/invitations/preview')
        .send({ token: first.token })
        .expect(404);

      await owner
        .delete(`/api/v1/orgs/${orgId}/invitations/${(second.body as { id: string }).id}`)
        .expect(204);
      const latest = await lastMail(app, 'x@atlas.test', 'invitation');
      await browser(app)
        .post('/api/v1/invitations/preview')
        .send({ token: latest.token })
        .expect(404);

      await owner
        .post(`/api/v1/orgs/${orgId}/invitations`)
        .send({ email: 'y@atlas.test', role: 'VIEWER' })
        .expect(201);
      const expiring = await lastMail(app, 'y@atlas.test', 'invitation');
      await prisma.invitation.updateMany({
        where: { email: 'y@atlas.test' },
        data: { expiresAt: new Date(Date.now() - 1) },
      });
      await browser(app)
        .post('/api/v1/invitations/preview')
        .send({ token: expiring.token })
        .expect(404);
    });

    it('refuse d’inviter un membre existant', async () => {
      const { client: owner } = await signUp(app, 'owner@atlas.test');
      const orgId = await createOrganization(owner);
      const response = await owner
        .post(`/api/v1/orgs/${orgId}/invitations`)
        .send({ email: 'owner@atlas.test', role: 'VIEWER' })
        .expect(409);
      expect(response.body).toMatchObject({ code: 'ALREADY_MEMBER' });
    });
  });

  describe('journal d’audit', () => {
    it('est consultable par les rôles autorisés, du plus récent au plus ancien, avec pagination', async () => {
      const { client: owner } = await signUp(app, 'owner@atlas.test', { fullName: '[DEMO] Karim' });
      const orgId = await createOrganization(owner);
      await owner.patch(`/api/v1/orgs/${orgId}`).send({ industry: 'Commerce' }).expect(200);
      const viewer = await addMember(owner, orgId, 'viewer@atlas.test', 'VIEWER');

      const page = await owner.get(`/api/v1/orgs/${orgId}/audit-logs?pageSize=2`).expect(200);
      const body = page.body as {
        data: { action: string; actor: { fullName: string } | null }[];
        meta: unknown;
      };
      expect(body.meta).toEqual({ page: 1, pageSize: 2, total: 4 });
      expect(body.data.map((d) => d.action)).toEqual(['invitation.accepted', 'invitation.created']);
      const filtered = await owner
        .get(`/api/v1/orgs/${orgId}/audit-logs?action=organization.updated`)
        .expect(200);
      expect(
        (filtered.body as { data: { actor: { fullName: string } }[] }).data[0]?.actor.fullName,
      ).toBe('[DEMO] Karim');

      await viewer.get(`/api/v1/orgs/${orgId}/audit-logs`).expect(403);
    });

    it('est en ajout seul : la base refuse toute modification ou suppression', async () => {
      const { client: owner } = await signUp(app, 'owner@atlas.test');
      await createOrganization(owner);
      await expect(prisma.$executeRaw`UPDATE audit_logs SET action = 'falsifie'`).rejects.toThrow(
        /ajout seul/,
      );
      await expect(prisma.$executeRaw`DELETE FROM audit_logs`).rejects.toThrow(/ajout seul/);
      await expect(prisma.auditLog.deleteMany()).rejects.toThrow();
    });
  });

  it('les données sensibles ne sont jamais renvoyées par l’API', async () => {
    const { client: owner } = await signUp(app, 'owner@atlas.test');
    const orgId = await createOrganization(owner);
    const responses = await Promise.all([
      owner.get('/api/v1/auth/me'),
      owner.get(`/api/v1/orgs/${orgId}/members`),
      owner.get(`/api/v1/orgs/${orgId}/audit-logs`),
    ]);
    for (const response of responses) {
      const text = JSON.stringify(response.body);
      expect(text).not.toMatch(/passwordHash|tokenHash|argon2/);
      expect(text).not.toContain(PASSWORD);
    }
  });
});
