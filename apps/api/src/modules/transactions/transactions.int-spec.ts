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

type Client = Awaited<ReturnType<typeof signUp>>['client'];
interface Tx {
  id: string;
  type: string;
  status: string;
  direction: string;
  amount: string;
  currency: string;
  version: number;
  transferGroupId: string | null;
  counterpartAccount: { id: string; name: string } | null;
  category: { id: string; name: string } | null;
}

describe('Sprint 3 — transactions', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: Client;
  let orgId: string;
  let bank: string;
  let cash: string;
  let euro: string;
  const today = todayIn('Africa/Casablanca');

  const base = () => `/api/v1/orgs/${orgId}`;
  const balanceOf = async (accountId: string) =>
    ((await owner.get(`${base()}/accounts/${accountId}`).expect(200)).body as { balance: string })
      .balance;
  const category = async (name: string) =>
    (
      (await owner.get(`${base()}/categories`).expect(200)).body as { id: string; name: string }[]
    ).find((c) => c.name === name)?.id ?? '';
  const expense = (overrides: Record<string, unknown> = {}) => ({
    type: 'EXPENSE',
    accountId: bank,
    date: '2026-03-15',
    description: 'Loyer mars',
    amount: '8000',
    ...overrides,
  });
  const create = async (body: Record<string, unknown>, status = 201) =>
    (await owner.post(`${base()}/transactions`).send(body).expect(status)).body as Tx;

  beforeAll(async () => {
    app = await createTestApp(testEnv());
    prisma = app.get(PrismaService);
  });
  beforeEach(async () => {
    await resetState(app);
    ({ client: owner } = await signUp(app, 'owner@atlas.test'));
    orgId = await createOrganization(owner);
    const account = async (name: string, currency: string, openingBalance: string, type = 'BANK') =>
      (
        (
          await owner
            .post(`${base()}/accounts`)
            .send({ name, type, currency, openingBalance, openingBalanceDate: '2026-01-01' })
            .expect(201)
        ).body as { id: string }
      ).id;
    bank = await account('Banque', 'MAD', '100000');
    cash = await account('Caisse', 'MAD', '500', 'CASH');
    euro = await account('Compte EUR', 'EUR', '1000');
  });
  afterAll(async () => {
    await app.close();
  });

  describe('saisie et validation', () => {
    it('un brouillon ne compte pas dans le solde ; une fois validé, il le met à jour', async () => {
      const draft = await create(expense({ categoryId: await category('Loyer') }));
      expect(draft).toMatchObject({
        status: 'DRAFT',
        direction: 'OUT',
        amount: '8000.00',
        currency: 'MAD',
        version: 1,
      });
      expect(draft.category?.name).toBe('Loyer');
      expect(await balanceOf(bank)).toBe('100000.00');

      const validated = (
        await owner.post(`${base()}/transactions/${draft.id}/validate`).expect(200)
      ).body as Tx;
      expect(validated).toMatchObject({ status: 'VALIDATED', version: 2 });
      expect(await balanceOf(bank)).toBe('92000.00');
      await owner.post(`${base()}/transactions/${draft.id}/validate`).expect(409);

      const history = (await owner.get(`${base()}/transactions/${draft.id}/history`).expect(200))
        .body as { action: string }[];
      expect(history.map((h) => h.action)).toEqual([
        'transaction.created',
        'transaction.validated',
      ]);
    });

    it('impose le sens selon le type et l’exige pour un ajustement', async () => {
      const income = await create({
        ...expense(),
        type: 'INCOME',
        description: 'Vente',
        direction: 'OUT',
      });
      expect(income.direction).toBe('IN');
      await create({ ...expense(), type: 'ADJUSTMENT' }, 400);
      const adjustment = await create({
        ...expense(),
        type: 'ADJUSTMENT',
        direction: 'IN',
        description: 'Écart de caisse',
      });
      expect(adjustment.direction).toBe('IN');
    });

    it('contrôle la catégorie : nature, archivage, organisation', async () => {
      const sales = await category('Ventes de marchandises');
      const mismatch = await owner
        .post(`${base()}/transactions`)
        .send(expense({ categoryId: sales }))
        .expect(400);
      expect(mismatch.body).toMatchObject({ code: 'CATEGORY_KIND_MISMATCH' });

      const rent = await category('Loyer');
      await owner.patch(`${base()}/categories/${rent}`).send({ archived: true }).expect(200);
      const archived = await owner
        .post(`${base()}/transactions`)
        .send(expense({ categoryId: rent }))
        .expect(400);
      expect(archived.body).toMatchObject({ code: 'CATEGORY_ARCHIVED' });

      const { client: other } = await signUp(app, 'other@rif.test');
      const otherOrg = await createOrganization(other, '[DEMO] Rif');
      const foreign = await prisma.category.findFirstOrThrow({
        where: { organizationId: otherOrg, kind: 'EXPENSE' },
      });
      await owner
        .post(`${base()}/transactions`)
        .send(expense({ categoryId: foreign.id }))
        .expect(404);
    });

    it('refuse une date antérieure au solde initial et un compte désactivé', async () => {
      const early = await owner
        .post(`${base()}/transactions`)
        .send(expense({ date: '2025-12-31' }))
        .expect(400);
      expect(early.body).toMatchObject({ code: 'DATE_BEFORE_OPENING_BALANCE' });
      await owner.patch(`${base()}/accounts/${cash}`).send({ isActive: false }).expect(200);
      const inactive = await owner
        .post(`${base()}/transactions`)
        .send(expense({ accountId: cash }))
        .expect(400);
      expect(inactive.body).toMatchObject({ code: 'ACCOUNT_INACTIVE' });
    });

    it('refuse le compte d’une autre organisation (service et clé composite en base)', async () => {
      const { client: other } = await signUp(app, 'other@rif.test');
      const otherOrg = await createOrganization(other, '[DEMO] Rif');
      const foreignAccount = (
        (
          await other
            .post(`/api/v1/orgs/${otherOrg}/accounts`)
            .send({
              name: 'Banque Rif',
              type: 'BANK',
              currency: 'MAD',
              openingBalance: '0',
              openingBalanceDate: '2026-01-01',
            })
            .expect(201)
        ).body as { id: string }
      ).id;
      await owner
        .post(`${base()}/transactions`)
        .send(expense({ accountId: foreignAccount }))
        .expect(404);
      await expect(
        prisma.transaction.create({
          data: {
            organizationId: orgId,
            accountId: foreignAccount,
            date: new Date('2026-03-01'),
            description: 'Fraude',
            amount: '1',
            direction: 'OUT',
            currency: 'MAD',
            type: 'EXPENSE',
            dedupHash: 'x',
          },
        }),
      ).rejects.toThrow();
    });

    it('signale un doublon probable, et l’accepte sur confirmation', async () => {
      await create(expense());
      const duplicate = await owner
        .post(`${base()}/transactions`)
        .send(expense({ description: '  LOYER   mars ', amount: '8000.00' }))
        .expect(409);
      expect(duplicate.body).toMatchObject({ code: 'POSSIBLE_DUPLICATE' });
      await create(expense({ allowDuplicate: true }));
      await create(expense({ date: '2026-03-16' }));
    });

    it('n’autorise la validation directe qu’aux rôles qui peuvent valider', async () => {
      await owner
        .post(`${base()}/invitations`)
        .send({ email: 'viewer@atlas.test', role: 'VIEWER' })
        .expect(201);
      const { token } = await lastMail(app, 'viewer@atlas.test', 'invitation');
      const { client: viewer } = await signUp(app, 'viewer@atlas.test', { verify: false });
      await viewer.post('/api/v1/invitations/accept').send({ token }).expect(200);
      await viewer.get(`${base()}/transactions`).expect(200);
      await viewer.post(`${base()}/transactions`).send(expense()).expect(403);

      const validated = await create(expense({ validate: true }));
      expect(validated.status).toBe('VALIDATED');
      await viewer
        .post(`${base()}/transactions/${validated.id}/void`)
        .send({ reason: 'Erreur' })
        .expect(403);
    });
  });

  describe('transferts entre comptes', () => {
    it('crée deux écritures liées, sans revenu ni dépense, validées et annulées ensemble', async () => {
      const legs = (
        await owner
          .post(`${base()}/transfers`)
          .send({
            fromAccountId: bank,
            toAccountId: cash,
            date: '2026-03-10',
            description: 'Alimentation caisse',
            amount: '2000',
          })
          .expect(201)
      ).body as Tx[];
      expect(legs).toHaveLength(2);
      expect(legs.map((l) => [l.type, l.direction, l.amount])).toEqual([
        ['TRANSFER', 'OUT', '2000.00'],
        ['TRANSFER', 'IN', '2000.00'],
      ]);
      expect(legs[0]?.transferGroupId).toBe(legs[1]?.transferGroupId);
      expect(legs[0]?.counterpartAccount?.id).toBe(cash);

      // Valider une écriture valide le transfert entier.
      await owner.post(`${base()}/transactions/${legs[1]?.id ?? ''}/validate`).expect(200);
      expect(await balanceOf(bank)).toBe('98000.00');
      expect(await balanceOf(cash)).toBe('2500.00');

      // Les totaux de trésorerie ignorent les transferts, sauf filtre explicite.
      const totals = (await owner.get(`${base()}/transactions`).expect(200)).body as {
        totals: unknown[];
      };
      expect(totals.totals).toEqual([]);
      const transferTotals = (await owner.get(`${base()}/transactions?type=TRANSFER`).expect(200))
        .body as { totals: unknown[] };
      expect(transferTotals.totals).toEqual([
        { currency: 'MAD', in: '2000.00', out: '2000.00', net: '0.00' },
      ]);

      // Cas critique §13.2 : un transfert ne crée ni revenu ni dépense.
      for (const type of ['INCOME', 'EXPENSE']) {
        const list = (await owner.get(`${base()}/transactions?type=${type}`).expect(200)).body as {
          meta: { total: number };
        };
        expect(list.meta.total).toBe(0);
      }

      await owner
        .patch(`${base()}/transactions/${legs[0]?.id ?? ''}`)
        .send({ version: 2, description: 'X' })
        .expect(409);
      await owner
        .post(`${base()}/transactions/${legs[0]?.id ?? ''}/void`)
        .send({ reason: 'Saisie en double' })
        .expect(200);
      const statuses = await prisma.transaction.findMany({
        where: { organizationId: orgId },
        select: { status: true },
      });
      expect(statuses.map((s) => s.status)).toEqual(['VOIDED', 'VOIDED']);
      expect(await balanceOf(bank)).toBe('100000.00');
      expect(await balanceOf(cash)).toBe('500.00');
    });

    it('entre deux devises, exige le montant reçu explicite (aucune conversion implicite)', async () => {
      const transfer = {
        fromAccountId: euro,
        toAccountId: bank,
        date: '2026-03-10',
        description: 'Rapatriement',
        amount: '100',
      };
      const missing = await owner.post(`${base()}/transfers`).send(transfer).expect(400);
      expect(missing.body).toMatchObject({ code: 'TRANSFER_AMOUNT_REQUIRED' });
      const legs = (
        await owner
          .post(`${base()}/transfers`)
          .send({ ...transfer, toAmount: '1085.47', validate: true })
          .expect(201)
      ).body as Tx[];
      expect(legs.map((l) => `${l.amount} ${l.currency}`)).toEqual(['100.00 EUR', '1085.47 MAD']);
      expect(await balanceOf(euro)).toBe('900.00');
      expect(await balanceOf(bank)).toBe('101085.47');

      const mismatch = await owner
        .post(`${base()}/transfers`)
        .send({
          fromAccountId: bank,
          toAccountId: cash,
          date: '2026-03-10',
          description: 'X',
          amount: '10',
          toAmount: '11',
        })
        .expect(400);
      expect(mismatch.body).toMatchObject({ code: 'TRANSFER_AMOUNT_MISMATCH' });
    });
  });

  describe('modification, annulation, suppression', () => {
    it('modifie un brouillon avec contrôle de version', async () => {
      const draft = await create(expense());
      const updated = (
        await owner
          .patch(`${base()}/transactions/${draft.id}`)
          .send({ version: 1, amount: '8500', description: 'Loyer mars (révisé)' })
          .expect(200)
      ).body as Tx;
      expect(updated).toMatchObject({ amount: '8500.00', version: 2 });
      const stale = await owner
        .patch(`${base()}/transactions/${draft.id}`)
        .send({ version: 1, amount: '9000' })
        .expect(409);
      expect(stale.body).toMatchObject({ code: 'CONCURRENT_UPDATE' });
      const log = await prisma.auditLog.findFirstOrThrow({
        where: { action: 'transaction.updated' },
      });
      expect(log.before).toEqual({ amount: '8000.0000', description: 'Loyer mars' });
    });

    it('une écriture validée ne se modifie ni ne se supprime : elle s’annule avec un motif', async () => {
      const validated = await create(expense({ validate: true }));
      const edit = await owner
        .patch(`${base()}/transactions/${validated.id}`)
        .send({ version: 1, amount: '1' })
        .expect(409);
      expect(edit.body).toMatchObject({ code: 'TRANSACTION_NOT_DRAFT' });
      await owner.delete(`${base()}/transactions/${validated.id}`).expect(409);

      await owner
        .post(`${base()}/transactions/${validated.id}/void`)
        .send({ reason: '' })
        .expect(400);
      const voided = (
        await owner
          .post(`${base()}/transactions/${validated.id}/void`)
          .send({ reason: 'Facture annulée par le bailleur' })
          .expect(200)
      ).body as Tx & { voidReason: string };
      expect(voided).toMatchObject({
        status: 'VOIDED',
        voidReason: 'Facture annulée par le bailleur',
      });
      expect(await balanceOf(bank)).toBe('100000.00');
      await owner
        .post(`${base()}/transactions/${validated.id}/void`)
        .send({ reason: 'Encore' })
        .expect(409);
    });

    it('la base elle-même interdit de modifier ou supprimer une écriture validée', async () => {
      const validated = await create(expense({ validate: true }));
      await expect(
        prisma.$executeRaw`UPDATE transactions SET amount = 1 WHERE id = ${validated.id}::uuid`,
      ).rejects.toThrow(/seules les annulations/);
      await expect(
        prisma.$executeRaw`DELETE FROM transactions WHERE id = ${validated.id}::uuid`,
      ).rejects.toThrow(/suppression interdite/);
    });

    it('supprime un brouillon et trace la suppression', async () => {
      const draft = await create(expense());
      await owner.delete(`${base()}/transactions/${draft.id}`).expect(204);
      await owner.get(`${base()}/transactions/${draft.id}`).expect(404);
      expect(
        await prisma.auditLog.count({
          where: { action: 'transaction.deleted', entityId: draft.id },
        }),
      ).toBe(1);
    });
  });

  describe('liste, recherche, filtres et totaux', () => {
    beforeEach(async () => {
      await create(expense({ description: 'Loyer janvier', date: '2026-01-15', validate: true }));
      await create(
        expense({
          description: 'Électricité',
          date: '2026-02-10',
          amount: '1250.40',
          validate: true,
        }),
      );
      await create({
        ...expense(),
        type: 'INCOME',
        description: 'Vente comptoir',
        date: '2026-02-20',
        amount: '15000',
        validate: true,
      });
      await create(
        expense({
          description: 'Fournitures',
          date: '2026-02-25',
          amount: '320',
          externalRef: 'FAC-2026-118',
        }),
      );
      await create({
        ...expense(),
        type: 'INCOME',
        accountId: euro,
        description: 'Export',
        date: '2026-02-26',
        amount: '500',
        validate: true,
      });
    });

    it('trie par date décroissante et pagine', async () => {
      const page1 = (await owner.get(`${base()}/transactions?pageSize=2`).expect(200)).body as {
        data: { description: string }[];
        meta: unknown;
      };
      expect(page1.meta).toEqual({ page: 1, pageSize: 2, total: 5 });
      expect(page1.data.map((t) => t.description)).toEqual(['Export', 'Fournitures']);
      const byAmount = (
        await owner.get(`${base()}/transactions?sort=amount:asc&pageSize=1`).expect(200)
      ).body as { data: { amount: string }[] };
      expect(byAmount.data[0]?.amount).toBe('320.00');
    });

    it('recherche sans tenir compte de la casse, y compris dans la référence', async () => {
      const search = async (q: string) =>
        (
          (await owner.get(`${base()}/transactions?q=${encodeURIComponent(q)}`).expect(200))
            .body as { data: { description: string }[] }
        ).data.map((t) => t.description);
      expect(await search('LOYER')).toEqual(['Loyer janvier']);
      expect(await search('fac-2026')).toEqual(['Fournitures']);
    });

    it('filtre par compte, statut, période et montant', async () => {
      const filter = async (params: string) =>
        (
          (await owner.get(`${base()}/transactions?${params}`).expect(200)).body as {
            meta: { total: number };
          }
        ).meta.total;
      expect(await filter(`accountId=${euro}`)).toBe(1);
      expect(await filter('status=DRAFT')).toBe(1);
      expect(await filter('dateFrom=2026-02-01&dateTo=2026-02-20')).toBe(2);
      expect(await filter('amountMin=1000&amountMax=10000')).toBe(2);
      expect(await filter('direction=IN')).toBe(2);
      await owner.get(`${base()}/transactions?status=PAYEE`).expect(400);
    });

    it('totalise les écritures validées par devise, sans jamais additionner deux devises', async () => {
      const list = (await owner.get(`${base()}/transactions`).expect(200)).body as {
        totals: unknown;
      };
      expect(list.totals).toEqual([
        { currency: 'EUR', in: '500.00', out: '0.00', net: '500.00' },
        { currency: 'MAD', in: '15000.00', out: '9250.40', net: '5749.60' },
      ]);
    });
  });

  describe('effets sur les comptes, les catégories et la trésorerie', () => {
    it('fige la devise d’un compte et borne la date de son solde initial dès la première transaction', async () => {
      await create(expense({ date: '2026-02-01' }));
      const currency = await owner
        .patch(`${base()}/accounts/${bank}`)
        .send({ currency: 'EUR' })
        .expect(409);
      expect(currency.body).toMatchObject({ code: 'ACCOUNT_CURRENCY_LOCKED' });
      const date = await owner
        .patch(`${base()}/accounts/${bank}`)
        .send({ openingBalanceDate: '2026-03-01' })
        .expect(409);
      expect(date.body).toMatchObject({ code: 'OPENING_DATE_AFTER_TRANSACTIONS' });
      await owner
        .patch(`${base()}/accounts/${bank}`)
        .send({ openingBalanceDate: '2026-02-01' })
        .expect(200);
      const account = (await owner.get(`${base()}/accounts/${bank}`).expect(200)).body as {
        hasTransactions: boolean;
      };
      expect(account.hasTransactions).toBe(true);
    });

    it('refuse de supprimer une catégorie utilisée', async () => {
      const custom = (
        (
          await owner
            .post(`${base()}/categories`)
            .send({ kind: 'EXPENSE', name: 'Projet A', pnlClass: 'OPERATING_EXPENSE' })
            .expect(201)
        ).body as { id: string }
      ).id;
      await create(expense({ categoryId: custom }));
      const response = await owner.delete(`${base()}/categories/${custom}`).expect(409);
      expect(response.body).toMatchObject({ code: 'CATEGORY_IN_USE' });
    });

    it('la trésorerie disponible suit les écritures validées jusqu’à aujourd’hui', async () => {
      await create(expense({ date: today, amount: '1000', validate: true }));
      const future = new Date(`${today}T00:00:00Z`);
      future.setUTCFullYear(future.getUTCFullYear() + 1);
      await create(
        expense({
          date: future.toISOString().slice(0, 10),
          amount: '50000',
          description: 'Échéance future',
          validate: true,
        }),
      );
      const summary = (await owner.get(`${base()}/accounts/summary`).expect(200)).body as {
        total: string;
        unconvertedCurrencies: string[];
      };
      // 100 000 − 1 000 + 500 (caisse) ; l'euro n'a pas de taux ; l'échéance future n'est pas encore dans le solde.
      expect(summary).toMatchObject({ total: '99500.00', unconvertedCurrencies: ['EUR'] });
    });
  });
});
