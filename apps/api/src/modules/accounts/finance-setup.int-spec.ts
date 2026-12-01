import { type INestApplication } from '@nestjs/common';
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
import { SYSTEM_CATEGORIES } from '../categories/domain/system-categories';

type Client = Awaited<ReturnType<typeof signUp>>['client'];

const account = (overrides: Record<string, unknown> = {}) => ({
  name: 'Banque principale',
  type: 'BANK',
  institution: '[DEMO] Banque Atlas',
  currency: 'MAD',
  openingBalance: '25000.50',
  openingBalanceDate: '2026-01-01',
  ...overrides,
});

describe('Sprint 2 — comptes, catégories, taux de change', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: Client;
  let orgId: string;
  const today = todayIn('Africa/Casablanca');

  beforeAll(async () => {
    app = await createTestApp(testEnv());
    prisma = app.get(PrismaService);
  });
  beforeEach(async () => {
    await resetState(app);
    ({ client: owner } = await signUp(app, 'owner@atlas.test'));
    orgId = await createOrganization(owner);
  });
  afterAll(async () => {
    await app.close();
  });

  async function addMember(email: string, role: string): Promise<Client> {
    await owner.post(`/api/v1/orgs/${orgId}/invitations`).send({ email, role }).expect(201);
    const { token } = await lastMail(app, email, 'invitation');
    const { client } = await signUp(app, email, { verify: false });
    await client.post('/api/v1/invitations/accept').send({ token }).expect(200);
    return client;
  }

  describe('comptes financiers', () => {
    it('crée un compte : montant en chaîne décimale, stocké en NUMERIC exact, audité', async () => {
      const created = await owner
        .post(`/api/v1/orgs/${orgId}/accounts`)
        .send(account())
        .expect(201);
      expect(created.body).toMatchObject({
        name: 'Banque principale',
        type: 'BANK',
        currency: 'MAD',
        openingBalance: '25000.50',
        openingBalanceDate: '2026-01-01',
        balance: '25000.50',
        isActive: true,
      });
      const stored = await prisma.financialAccount.findFirstOrThrow();
      expect(stored.openingBalance.toFixed(4)).toBe('25000.5000');
      expect(await prisma.auditLog.count({ where: { action: 'account.created' } })).toBe(1);
    });

    it('refuse un montant transmis comme nombre JSON ou trop précis', async () => {
      const asNumber = await owner
        .post(`/api/v1/orgs/${orgId}/accounts`)
        .send(account({ openingBalance: 25000.5 }))
        .expect(400);
      expect(asNumber.body).toMatchObject({ code: 'VALIDATION_FAILED' });
      await owner
        .post(`/api/v1/orgs/${orgId}/accounts`)
        .send(account({ openingBalance: '1.00001' }))
        .expect(400);
    });

    it('refuse deux comptes de même nom (sans tenir compte de la casse)', async () => {
      await owner.post(`/api/v1/orgs/${orgId}/accounts`).send(account()).expect(201);
      const duplicate = await owner
        .post(`/api/v1/orgs/${orgId}/accounts`)
        .send(account({ name: 'BANQUE PRINCIPALE' }))
        .expect(409);
      expect(duplicate.body).toMatchObject({ code: 'ACCOUNT_NAME_TAKEN' });
    });

    it('modifie et désactive un compte ; seuls les champs changés sont audités', async () => {
      const { body } = await owner
        .post(`/api/v1/orgs/${orgId}/accounts`)
        .send(account())
        .expect(201);
      const id = (body as { id: string }).id;
      const updated = await owner
        .patch(`/api/v1/orgs/${orgId}/accounts/${id}`)
        .send({ openingBalance: '30000', isActive: false })
        .expect(200);
      expect(updated.body).toMatchObject({ openingBalance: '30000.00', isActive: false });
      const log = await prisma.auditLog.findFirstOrThrow({ where: { action: 'account.updated' } });
      expect(log.before).toEqual({ openingBalance: '25000.5000', isActive: true });
      expect(log.after).toEqual({ openingBalance: '30000.0000', isActive: false });
    });

    it('un compte d’une autre organisation donne 404', async () => {
      const { client: other } = await signUp(app, 'other@rif.test');
      const otherOrg = await createOrganization(other, '[DEMO] Rif');
      const { body } = await other
        .post(`/api/v1/orgs/${otherOrg}/accounts`)
        .send(account())
        .expect(201);
      const otherId = (body as { id: string }).id;
      await owner.get(`/api/v1/orgs/${orgId}/accounts/${otherId}`).expect(404);
      await owner
        .patch(`/api/v1/orgs/${orgId}/accounts/${otherId}`)
        .send({ name: 'Piraté' })
        .expect(404);
    });

    it('le Viewer consulte, le comptable gère', async () => {
      const viewer = await addMember('viewer@atlas.test', 'VIEWER');
      const accountant = await addMember('compta@atlas.test', 'ACCOUNTANT');
      await viewer.get(`/api/v1/orgs/${orgId}/accounts`).expect(200);
      await viewer.post(`/api/v1/orgs/${orgId}/accounts`).send(account()).expect(403);
      await accountant.post(`/api/v1/orgs/${orgId}/accounts`).send(account()).expect(201);
    });
  });

  describe('trésorerie disponible et devises', () => {
    it('ne compte que les comptes actifs, en devise de base', async () => {
      await owner
        .post(`/api/v1/orgs/${orgId}/accounts`)
        .send(account({ openingBalance: '0.10' }))
        .expect(201);
      await owner
        .post(`/api/v1/orgs/${orgId}/accounts`)
        .send(account({ name: 'Caisse', type: 'CASH', openingBalance: '0.20' }))
        .expect(201);
      await owner
        .post(`/api/v1/orgs/${orgId}/accounts`)
        .send(account({ name: 'Ancien compte', openingBalance: '999', isActive: false }))
        .expect(201);
      const summary = await owner.get(`/api/v1/orgs/${orgId}/accounts/summary`).expect(200);
      expect(summary.body).toMatchObject({
        baseCurrency: 'MAD',
        asOf: today,
        total: '0.30',
        unconvertedCurrencies: [],
      });
    });

    it('n’additionne jamais une devise sans taux, puis l’intègre une fois le taux saisi', async () => {
      await owner
        .post(`/api/v1/orgs/${orgId}/accounts`)
        .send(account({ openingBalance: '5000' }))
        .expect(201);
      await owner
        .post(`/api/v1/orgs/${orgId}/accounts`)
        .send(account({ name: 'Compte EUR', currency: 'EUR', openingBalance: '1000' }))
        .expect(201);

      const before = await owner.get(`/api/v1/orgs/${orgId}/accounts/summary`).expect(200);
      expect(before.body).toMatchObject({ total: '5000.00', unconvertedCurrencies: ['EUR'] });

      // Un taux futur n'est pas utilisé ; le dernier taux connu à ce jour l'est.
      await owner
        .post(`/api/v1/orgs/${orgId}/exchange-rates`)
        .send({ currency: 'EUR', rate: '10.5', rateDate: '2020-01-01' })
        .expect(201);
      await owner
        .post(`/api/v1/orgs/${orgId}/exchange-rates`)
        .send({ currency: 'EUR', rate: '10.8547', rateDate: today })
        .expect(201);
      await owner
        .post(`/api/v1/orgs/${orgId}/exchange-rates`)
        .send({ currency: 'EUR', rate: '99', rateDate: '2099-01-01' })
        .expect(201);

      const after = await owner.get(`/api/v1/orgs/${orgId}/accounts/summary`).expect(200);
      expect(after.body).toMatchObject({ total: '15854.70', unconvertedCurrencies: [] });
      expect((after.body as { byCurrency: unknown[] }).byCurrency).toContainEqual({
        currency: 'EUR',
        amount: '1000.00',
        accountCount: 1,
        converted: '10854.70',
        rate: '10.85470000',
        rateDate: today,
      });
    });

    it('remplace un taux saisi deux fois pour la même date, et refuse la devise de base', async () => {
      await owner
        .post(`/api/v1/orgs/${orgId}/exchange-rates`)
        .send({ currency: 'USD', rate: '9.9', rateDate: today })
        .expect(201);
      await owner
        .post(`/api/v1/orgs/${orgId}/exchange-rates`)
        .send({ currency: 'USD', rate: '10.01', rateDate: today })
        .expect(201);
      const rates = await owner.get(`/api/v1/orgs/${orgId}/exchange-rates`).expect(200);
      expect(rates.body).toEqual([
        expect.objectContaining({ currency: 'USD', baseCurrency: 'MAD', rate: '10.01000000' }),
      ]);
      expect(await prisma.auditLog.count({ where: { action: 'exchange_rate.updated' } })).toBe(1);

      const same = await owner
        .post(`/api/v1/orgs/${orgId}/exchange-rates`)
        .send({ currency: 'MAD', rate: '1', rateDate: today })
        .expect(400);
      expect(same.body).toMatchObject({ code: 'SAME_AS_BASE_CURRENCY' });
      await owner
        .post(`/api/v1/orgs/${orgId}/exchange-rates`)
        .send({ currency: 'USD', rate: '0', rateDate: today })
        .expect(400);

      const id = (rates.body as { id: string }[])[0]?.id ?? '';
      await owner.delete(`/api/v1/orgs/${orgId}/exchange-rates/${id}`).expect(204);
      await owner.delete(`/api/v1/orgs/${orgId}/exchange-rates/${id}`).expect(404);
    });

    it('verrouille la devise de base dès qu’un compte existe', async () => {
      const free = await owner
        .patch(`/api/v1/orgs/${orgId}`)
        .send({ baseCurrency: 'EUR' })
        .expect(200);
      expect(free.body).toMatchObject({ baseCurrency: 'EUR', baseCurrencyLocked: false });
      await owner.patch(`/api/v1/orgs/${orgId}`).send({ baseCurrency: 'MAD' }).expect(200);

      await owner.post(`/api/v1/orgs/${orgId}/accounts`).send(account()).expect(201);
      const org = await owner.get(`/api/v1/orgs/${orgId}`).expect(200);
      expect(org.body).toMatchObject({ baseCurrencyLocked: true });
      const locked = await owner
        .patch(`/api/v1/orgs/${orgId}`)
        .send({ baseCurrency: 'EUR' })
        .expect(409);
      expect(locked.body).toMatchObject({ code: 'BASE_CURRENCY_LOCKED' });
      // Les autres paramètres restent modifiables, y compris en renvoyant la même devise.
      await owner
        .patch(`/api/v1/orgs/${orgId}`)
        .send({ baseCurrency: 'MAD', industry: 'Commerce' })
        .expect(200);
    });

    it('verrouille aussi la devise de base dès qu’un taux existe', async () => {
      await owner
        .post(`/api/v1/orgs/${orgId}/exchange-rates`)
        .send({ currency: 'EUR', rate: '10.8', rateDate: today })
        .expect(201);
      await owner.patch(`/api/v1/orgs/${orgId}`).send({ baseCurrency: 'USD' }).expect(409);
    });

    it('le Viewer ne peut pas saisir de taux', async () => {
      const viewer = await addMember('viewer@atlas.test', 'VIEWER');
      await viewer.get(`/api/v1/orgs/${orgId}/exchange-rates`).expect(200);
      await viewer
        .post(`/api/v1/orgs/${orgId}/exchange-rates`)
        .send({ currency: 'EUR', rate: '10', rateDate: today })
        .expect(403);
    });
  });

  describe('catégories', () => {
    type Category = {
      id: string;
      name: string;
      kind: string;
      parentId: string | null;
      isSystem: boolean;
      archived: boolean;
    };
    const list = async () =>
      (await owner.get(`/api/v1/orgs/${orgId}/categories`).expect(200)).body as Category[];

    it('propose les catégories système dans la langue de l’organisation, dès sa création', async () => {
      const categories = await list();
      expect(categories).toHaveLength(SYSTEM_CATEGORIES.length);
      expect(categories.every((c) => c.isSystem)).toBe(true);
      expect(categories.map((c) => c.name)).toContain('Achats de marchandises');

      const { client: other } = await signUp(app, 'other@rif.test');
      const response = await other
        .post('/api/v1/orgs')
        .send({ legalName: '[DEMO] Rif', locale: 'en' })
        .expect(201);
      const english = (
        await other
          .get(`/api/v1/orgs/${(response.body as { id: string }).id}/categories`)
          .expect(200)
      ).body as Category[];
      expect(english.map((c) => c.name)).toContain('Purchases of goods');
    });

    it('recrée les catégories système manquantes pour une organisation antérieure', async () => {
      await prisma.category.deleteMany({ where: { organizationId: orgId } });
      expect(await list()).toHaveLength(SYSTEM_CATEGORIES.length);
    });

    it('crée une sous-catégorie de même nature, sur un seul niveau', async () => {
      const rent = (await list()).find((c) => c.name === 'Loyer');
      const created = await owner
        .post(`/api/v1/orgs/${orgId}/categories`)
        .send({
          kind: 'EXPENSE',
          name: 'Loyer entrepôt',
          pnlClass: 'OPERATING_EXPENSE',
          parentId: rent?.id,
        })
        .expect(201);
      const child = created.body as Category;
      expect(child).toMatchObject({ parentId: rent?.id, isSystem: false });

      const sales = (await list()).find((c) => c.name === 'Ventes de marchandises');
      const mismatch = await owner
        .post(`/api/v1/orgs/${orgId}/categories`)
        .send({ kind: 'EXPENSE', name: 'X', pnlClass: 'OPERATING_EXPENSE', parentId: sales?.id })
        .expect(400);
      expect(mismatch.body).toMatchObject({ code: 'PARENT_KIND_MISMATCH' });

      const tooDeep = await owner
        .post(`/api/v1/orgs/${orgId}/categories`)
        .send({ kind: 'EXPENSE', name: 'Y', pnlClass: 'OPERATING_EXPENSE', parentId: child.id })
        .expect(400);
      expect(tooDeep.body).toMatchObject({ code: 'PARENT_DEPTH_EXCEEDED' });

      // La liste présente chaque parent suivi de ses sous-catégories.
      const ordered = await list();
      const rentIndex = ordered.findIndex((c) => c.id === rent?.id);
      expect(ordered[rentIndex + 1]?.id).toBe(child.id);
    });

    it('refuse un classement incompatible et un nom en double', async () => {
      await owner
        .post(`/api/v1/orgs/${orgId}/categories`)
        .send({ kind: 'INCOME', name: 'Revenu', pnlClass: 'COST_OF_SALES' })
        .expect(400);
      const duplicate = await owner
        .post(`/api/v1/orgs/${orgId}/categories`)
        .send({ kind: 'EXPENSE', name: 'loyer', pnlClass: 'OPERATING_EXPENSE' })
        .expect(409);
      expect(duplicate.body).toMatchObject({ code: 'CATEGORY_NAME_TAKEN' });
      const rent = (await list()).find((c) => c.name === 'Loyer');
      await owner
        .patch(`/api/v1/orgs/${orgId}/categories/${rent?.id ?? ''}`)
        .send({ pnlClass: 'REVENUE' })
        .expect(400);
    });

    it('refuse un parent appartenant à une autre organisation (404)', async () => {
      const { client: other } = await signUp(app, 'other@rif.test');
      const otherOrg = await createOrganization(other, '[DEMO] Rif');
      const foreign = (
        (await other.get(`/api/v1/orgs/${otherOrg}/categories`).expect(200)).body as Category[]
      ).find((c) => c.kind === 'EXPENSE');
      await owner
        .post(`/api/v1/orgs/${orgId}/categories`)
        .send({ kind: 'EXPENSE', name: 'Intrusion', pnlClass: 'OTHER', parentId: foreign?.id })
        .expect(404);
    });

    it('archive un parent avec ses sous-catégories, et ne restaure pas un enfant sous un parent archivé', async () => {
      const rent = (await list()).find((c) => c.name === 'Loyer');
      const child = (
        await owner
          .post(`/api/v1/orgs/${orgId}/categories`)
          .send({
            kind: 'EXPENSE',
            name: 'Loyer bureau',
            pnlClass: 'OPERATING_EXPENSE',
            parentId: rent?.id,
          })
          .expect(201)
      ).body as Category;

      await owner
        .patch(`/api/v1/orgs/${orgId}/categories/${rent?.id ?? ''}`)
        .send({ archived: true })
        .expect(200);
      expect(
        (await list())
          .filter((c) => c.archived)
          .map((c) => c.id)
          .sort(),
      ).toEqual([rent?.id, child.id].sort());

      const blocked = await owner
        .patch(`/api/v1/orgs/${orgId}/categories/${child.id}`)
        .send({ archived: false })
        .expect(400);
      expect(blocked.body).toMatchObject({ code: 'PARENT_ARCHIVED' });
      await owner
        .patch(`/api/v1/orgs/${orgId}/categories/${rent?.id ?? ''}`)
        .send({ archived: false })
        .expect(200);
      await owner
        .patch(`/api/v1/orgs/${orgId}/categories/${child.id}`)
        .send({ archived: false })
        .expect(200);
    });

    it('supprime une catégorie personnalisée, jamais une catégorie système ni un parent', async () => {
      const rent = (await list()).find((c) => c.name === 'Loyer');
      const system = await owner
        .delete(`/api/v1/orgs/${orgId}/categories/${rent?.id ?? ''}`)
        .expect(409);
      expect(system.body).toMatchObject({ code: 'SYSTEM_CATEGORY_NOT_DELETABLE' });

      const parent = (
        await owner
          .post(`/api/v1/orgs/${orgId}/categories`)
          .send({ kind: 'EXPENSE', name: 'Projets', pnlClass: 'OTHER' })
          .expect(201)
      ).body as Category;
      const child = (
        await owner
          .post(`/api/v1/orgs/${orgId}/categories`)
          .send({ kind: 'EXPENSE', name: 'Projet A', pnlClass: 'OTHER', parentId: parent.id })
          .expect(201)
      ).body as Category;
      const withChildren = await owner
        .delete(`/api/v1/orgs/${orgId}/categories/${parent.id}`)
        .expect(409);
      expect(withChildren.body).toMatchObject({ code: 'CATEGORY_HAS_CHILDREN' });
      await owner.delete(`/api/v1/orgs/${orgId}/categories/${child.id}`).expect(204);
      await owner.delete(`/api/v1/orgs/${orgId}/categories/${parent.id}`).expect(204);
      expect(await prisma.auditLog.count({ where: { action: 'category.deleted' } })).toBe(2);
    });

    it('l’Analyst consulte mais ne modifie pas les catégories', async () => {
      const analyst = await addMember('analyst@atlas.test', 'ANALYST');
      await analyst.get(`/api/v1/orgs/${orgId}/categories`).expect(200);
      await analyst
        .post(`/api/v1/orgs/${orgId}/categories`)
        .send({ kind: 'EXPENSE', name: 'Z', pnlClass: 'OTHER' })
        .expect(403);
    });

    it('la base refuse une catégorie dont le parent est dans une autre organisation (clé composite)', async () => {
      const { client: other } = await signUp(app, 'other@rif.test');
      const otherOrg = await createOrganization(other, '[DEMO] Rif');
      const foreign = await prisma.category.findFirstOrThrow({
        where: { organizationId: otherOrg, kind: 'EXPENSE' },
      });
      await expect(
        prisma.category.create({
          data: {
            organizationId: orgId,
            kind: 'EXPENSE',
            name: 'Fraude',
            pnlClass: 'OTHER',
            color: '#475569',
            parentId: foreign.id,
          },
        }),
      ).rejects.toThrow();
    });
  });
});
