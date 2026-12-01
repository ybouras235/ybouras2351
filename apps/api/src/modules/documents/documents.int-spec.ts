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
import { PrismaService } from '../../infra/prisma/prisma.service';

type Client = Awaited<ReturnType<typeof signUp>>['client'];
interface Doc {
  id: string;
  kind: string;
  status: string;
  lifecycle: string;
  subtotal: string;
  taxAmount: string;
  total: string;
  paidAmount: string;
  remaining: string;
  overdueDays: number | null;
  version: number;
  payments?: { id: string; amount: string; transaction: { id: string; status: string } }[];
}
interface Party {
  id: string;
  stats: {
    amounts: { currency: string; billed: string; paid: string; remaining: string }[];
    documentCount: number;
    overdueCount: number;
  };
}

describe('Sprint 4 — factures, paiements partiels, clients et fournisseurs', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: Client;
  let orgId: string;
  let bank: string;
  let euro: string;
  let customer: string;
  let supplier: string;

  const base = () => `/api/v1/orgs/${orgId}`;
  const party = async (kind: string, name: string) =>
    ((await owner.post(`${base()}/counterparties`).send({ kind, name }).expect(201)).body as Party)
      .id;
  const invoice = (overrides: Record<string, unknown> = {}) => ({
    kind: 'INVOICE',
    counterpartyId: customer,
    reference: 'F-2026-001',
    issueDate: '2026-03-01',
    dueDate: '2099-03-31',
    currency: 'MAD',
    subtotal: '10000',
    taxRate: '20',
    ...overrides,
  });
  const createDoc = async (body: Record<string, unknown>, status = 201) =>
    (await owner.post(`${base()}/documents`).send(body).expect(status)).body as Doc;
  const issued = async (body: Record<string, unknown> = {}) => {
    const draft = await createDoc(invoice(body));
    return (await owner.post(`${base()}/documents/${draft.id}/issue`).expect(200)).body as Doc;
  };
  const pay = async (id: string, body: Record<string, unknown>, status = 201) =>
    (
      await owner
        .post(`${base()}/documents/${id}/payments`)
        .send({ accountId: bank, date: '2026-03-10', validate: true, ...body })
        .expect(status)
    ).body as Doc;
  const balanceOf = async (accountId: string) =>
    ((await owner.get(`${base()}/accounts/${accountId}`).expect(200)).body as { balance: string })
      .balance;

  beforeAll(async () => {
    app = await createTestApp(testEnv());
    prisma = app.get(PrismaService);
  });
  beforeEach(async () => {
    await resetState(app);
    ({ client: owner } = await signUp(app, 'owner@atlas.test'));
    orgId = await createOrganization(owner);
    const account = async (name: string, currency: string) =>
      (
        (
          await owner
            .post(`${base()}/accounts`)
            .send({
              name,
              type: 'BANK',
              currency,
              openingBalance: '0',
              openingBalanceDate: '2026-01-01',
            })
            .expect(201)
        ).body as { id: string }
      ).id;
    bank = await account('Banque', 'MAD');
    euro = await account('Compte EUR', 'EUR');
    customer = await party('CUSTOMER', 'Client Atlas');
    supplier = await party('SUPPLIER', 'Fournisseur Rif');
  });
  afterAll(async () => {
    await app.close();
  });

  describe('montants HT, TVA, TTC', () => {
    it('calcule TVA et TTC côté serveur, arrondis au centime', async () => {
      const doc = await createDoc(invoice({ subtotal: '1234.57', taxRate: '20' }));
      expect(doc).toMatchObject({
        subtotal: '1234.57',
        taxAmount: '246.91',
        total: '1481.48',
        status: 'DRAFT',
      });
      const exempt = await createDoc(invoice({ reference: 'F-2', subtotal: '500', taxRate: '0' }));
      expect(exempt.total).toBe('500.00');
    });

    it('refuse une échéance avant l’émission et un taux invalide', async () => {
      await createDoc(invoice({ dueDate: '2026-02-01' }), 400);
      await createDoc(invoice({ taxRate: '120' }), 400);
      await createDoc(invoice({ subtotal: '-5' }), 400);
    });

    it('exige un client pour une facture émise et un fournisseur pour une facture fournisseur', async () => {
      await createDoc(invoice({ counterpartyId: supplier }), 400);
      await createDoc({ ...invoice({ kind: 'BILL' }), counterpartyId: customer }, 400);
      await createDoc({ ...invoice({ kind: 'BILL' }), counterpartyId: supplier }, 201);
    });

    it('une référence est unique par organisation (factures) et par fournisseur (factures fournisseurs)', async () => {
      await createDoc(invoice());
      const conflict = await owner.post(`${base()}/documents`).send(invoice()).expect(409);
      expect((conflict.body as { code: string }).code).toBe('DOCUMENT_REFERENCE_TAKEN');
      const other = await party('SUPPLIER', 'Fournisseur Souss');
      await createDoc(invoice({ kind: 'BILL', counterpartyId: supplier, reference: 'A-1' }));
      await createDoc(invoice({ kind: 'BILL', counterpartyId: other, reference: 'A-1' }));
      await createDoc(invoice({ kind: 'BILL', counterpartyId: supplier, reference: 'A-1' }), 409);
    });
  });

  describe('cycle de vie', () => {
    it('un brouillon se modifie entièrement ; un document émis n’accepte que l’échéance, la référence et la description', async () => {
      const draft = await createDoc(invoice());
      const edited = (
        await owner
          .patch(`${base()}/documents/${draft.id}`)
          .send({ version: draft.version, subtotal: '2000' })
          .expect(200)
      ).body as Doc;
      expect(edited.total).toBe('2400.00');
      await owner
        .patch(`${base()}/documents/${draft.id}`)
        .send({ version: draft.version, subtotal: '1' })
        .expect(409);

      const doc = (await owner.post(`${base()}/documents/${draft.id}/issue`).expect(200))
        .body as Doc;
      expect(doc.status).toBe('ISSUED');
      await owner
        .patch(`${base()}/documents/${doc.id}`)
        .send({ version: doc.version, subtotal: '1' })
        .expect(409);
      const moved = (
        await owner
          .patch(`${base()}/documents/${doc.id}`)
          .send({ version: doc.version, dueDate: '2099-12-31' })
          .expect(200)
      ).body as Doc;
      expect(moved.total).toBe('2400.00');
      await owner.delete(`${base()}/documents/${doc.id}`).expect(409);
    });

    it('la base fige les montants d’un document émis et interdit sa suppression', async () => {
      const doc = await issued();
      await expect(
        prisma.$executeRaw`UPDATE documents SET subtotal = 1 WHERE id = ${doc.id}::uuid`,
      ).rejects.toThrow(/figés/);
      await expect(
        prisma.$executeRaw`DELETE FROM documents WHERE id = ${doc.id}::uuid`,
      ).rejects.toThrow(/suppression interdite/);
      await expect(
        prisma.$executeRaw`UPDATE documents SET total = 999, subtotal = 999, tax_amount = 0 WHERE id = ${doc.id}::uuid`,
      ).rejects.toThrow();
    });

    it('n’émet pas un document à zéro ; supprime un brouillon', async () => {
      const zero = await createDoc(invoice({ subtotal: '0' }));
      await owner.post(`${base()}/documents/${zero.id}/issue`).expect(400);
      await owner.delete(`${base()}/documents/${zero.id}`).expect(204);
      await owner.get(`${base()}/documents/${zero.id}`).expect(404);
    });

    it('calcule le retard sur la date du jour de l’organisation', async () => {
      const late = await issued({ issueDate: '2026-01-01', dueDate: '2026-01-31' });
      expect(late.status).toBe('OVERDUE');
      expect(late.overdueDays).toBeGreaterThan(0);
    });
  });

  describe('paiements partiels', () => {
    it('recalcule le reste dû à chaque paiement validé, sans compter un brouillon', async () => {
      const doc = await issued();
      expect(doc.total).toBe('12000.00');
      const first = await pay(doc.id, { amount: '5000' });
      expect(first).toMatchObject({
        paidAmount: '5000.00',
        remaining: '7000.00',
        status: 'PARTIALLY_PAID',
      });

      const withDraft = await pay(doc.id, { amount: '3000', validate: false });
      expect(withDraft.paidAmount).toBe('5000.00');
      const draftTx =
        withDraft.payments?.find((p) => p.transaction.status === 'DRAFT')?.transaction.id ?? '';
      await owner.post(`${base()}/transactions/${draftTx}/validate`).expect(200);

      const after = (await owner.get(`${base()}/documents/${doc.id}`).expect(200)).body as Doc;
      expect(after).toMatchObject({ paidAmount: '8000.00', remaining: '4000.00' });

      const paid = await pay(doc.id, { amount: '4000' });
      expect(paid).toMatchObject({ status: 'PAID', remaining: '0.00' });
      expect(await balanceOf(bank)).toBe('12000.00');
    });

    it('refuse un dépassement, brouillons compris, et le paiement d’un brouillon', async () => {
      const draft = await createDoc(invoice());
      await pay(draft.id, { amount: '10' }, 409);
      const doc = await issued({ reference: 'F-9' });
      await pay(doc.id, { amount: '10000', validate: false });
      const over = await owner
        .post(`${base()}/documents/${doc.id}/payments`)
        .send({ accountId: bank, date: '2026-03-10', amount: '2000.01' })
        .expect(400);
      expect((over.body as { code: string }).code).toBe('PAYMENT_EXCEEDS_BALANCE');
      await pay(doc.id, { amount: '2000' });
    });

    it('refuse un compte dans une autre devise et une date antérieure à l’émission', async () => {
      const doc = await issued();
      const mismatch = await owner
        .post(`${base()}/documents/${doc.id}/payments`)
        .send({ accountId: euro, date: '2026-03-10', amount: '100' })
        .expect(400);
      expect((mismatch.body as { code: string }).code).toBe('PAYMENT_CURRENCY_MISMATCH');
      await pay(doc.id, { amount: '100', date: '2026-02-01' }, 400);
    });

    it('un paiement annulé ne compte plus ; supprimer un brouillon de paiement le retire', async () => {
      const doc = await issued();
      const paid = await pay(doc.id, { amount: '5000' });
      const txId = paid.payments?.[0]?.transaction.id ?? '';
      await owner
        .post(`${base()}/transactions/${txId}/void`)
        .send({ reason: 'Chèque rejeté' })
        .expect(200);
      const voided = (await owner.get(`${base()}/documents/${doc.id}`).expect(200)).body as Doc;
      expect(voided).toMatchObject({ paidAmount: '0.00', remaining: '12000.00', status: 'ISSUED' });
      expect(await balanceOf(bank)).toBe('0.00');

      const drafted = await pay(doc.id, { amount: '12000', validate: false });
      const draftTx =
        drafted.payments?.find((p) => p.transaction.status === 'DRAFT')?.transaction.id ?? '';
      await owner.delete(`${base()}/transactions/${draftTx}`).expect(204);
      const after = (await owner.get(`${base()}/documents/${doc.id}`).expect(200)).body as Doc;
      expect(after.payments).toHaveLength(1);
    });

    it('relie la transaction à la facture et au tiers ; elle ne se modifie pas en direct', async () => {
      const doc = await issued();
      const paid = await pay(doc.id, { amount: '1000', validate: false });
      const txId = paid.payments?.[0]?.transaction.id ?? '';
      const tx = (await owner.get(`${base()}/transactions/${txId}`).expect(200)).body as {
        type: string;
        version: number;
        counterparty: { id: string } | null;
        document: { id: string; kind: string; reference: string } | null;
      };
      expect(tx.type).toBe('INCOME');
      expect(tx.counterparty?.id).toBe(customer);
      expect(tx.document).toEqual({ id: doc.id, kind: 'INVOICE', reference: 'F-2026-001' });
      const locked = await owner
        .patch(`${base()}/transactions/${txId}`)
        .send({ version: tx.version, amount: '50' })
        .expect(409);
      expect((locked.body as { code: string }).code).toBe('TRANSACTION_LINKED_TO_DOCUMENT');
    });

    it('n’annule pas un document tant qu’un paiement est actif', async () => {
      const doc = await issued();
      const paid = await pay(doc.id, { amount: '100' });
      await owner
        .post(`${base()}/documents/${doc.id}/cancel`)
        .send({ reason: 'Erreur' })
        .expect(409);
      await owner
        .post(`${base()}/transactions/${paid.payments?.[0]?.transaction.id ?? ''}/void`)
        .send({ reason: 'Erreur' })
        .expect(200);
      const cancelled = (
        await owner
          .post(`${base()}/documents/${doc.id}/cancel`)
          .send({ reason: 'Erreur' })
          .expect(200)
      ).body as Doc;
      expect(cancelled.status).toBe('CANCELLED');
      await pay(doc.id, { amount: '1' }, 409);
    });

    it('une facture fournisseur crée un décaissement', async () => {
      const bill = await issued({
        kind: 'BILL',
        counterpartyId: supplier,
        reference: 'FR-1',
        subtotal: '1000',
      });
      await pay(bill.id, { amount: '1200' });
      expect(await balanceOf(bank)).toBe('-1200.00');
    });
  });

  describe('listes, filtres et tiers', () => {
    it('filtre par statut et totalise facturé, payé et reste dû des documents émis', async () => {
      const a = await issued({ reference: 'A' });
      await issued({ reference: 'B', subtotal: '500' });
      await createDoc(invoice({ reference: 'C' }));
      await pay(a.id, { amount: '2000' });
      const list = (await owner.get(`${base()}/documents?kind=INVOICE`).expect(200)).body as {
        data: Doc[];
        totals: { currency: string; billed: string; paid: string; remaining: string }[];
      };
      expect(list.data).toHaveLength(3);
      expect(list.totals).toEqual([
        { currency: 'MAD', billed: '12600.00', paid: '2000.00', remaining: '10600.00' },
      ]);
      const partial = (
        await owner.get(`${base()}/documents?kind=INVOICE&status=PARTIALLY_PAID`).expect(200)
      ).body as { data: Doc[] };
      expect(partial.data.map((d) => d.id)).toEqual([a.id]);
      const drafts = (await owner.get(`${base()}/documents?kind=INVOICE&status=DRAFT`).expect(200))
        .body as { data: Doc[] };
      expect(drafts.data).toHaveLength(1);
      const bills = (await owner.get(`${base()}/documents?kind=BILL`).expect(200)).body as {
        data: Doc[];
      };
      expect(bills.data).toHaveLength(0);
    });

    it('donne pour chaque client le facturé, le payé, le reste dû et les retards', async () => {
      const a = await issued({ reference: 'A' });
      await issued({
        reference: 'B',
        issueDate: '2026-01-01',
        dueDate: '2026-01-15',
        subtotal: '100',
      });
      await pay(a.id, { amount: '1000' });
      const list = (await owner.get(`${base()}/counterparties?kind=CUSTOMER`).expect(200))
        .body as Party[];
      const stats = list.find((p) => p.id === customer)?.stats;
      expect(stats).toEqual({
        amounts: [{ currency: 'MAD', billed: '12120.00', paid: '1000.00', remaining: '11120.00' }],
        documentCount: 2,
        overdueCount: 1,
      });
    });

    it('rattache un client à un revenu saisi à la main, mais pas un fournisseur ni à un transfert', async () => {
      const income = {
        type: 'INCOME',
        accountId: bank,
        date: '2026-03-01',
        description: 'Vente comptoir',
        amount: '100',
      };
      await owner
        .post(`${base()}/transactions`)
        .send({ ...income, counterpartyId: customer })
        .expect(201);
      await owner
        .post(`${base()}/transactions`)
        .send({ ...income, description: 'x', counterpartyId: supplier })
        .expect(400);
      await owner
        .post(`${base()}/transactions`)
        .send({
          type: 'ADJUSTMENT',
          direction: 'IN',
          accountId: bank,
          date: '2026-03-01',
          description: 'adj',
          amount: '1',
          counterpartyId: customer,
        })
        .expect(400);
    });

    it('refuse les noms en double et archive un tiers, qui ne peut plus être choisi', async () => {
      await owner
        .post(`${base()}/counterparties`)
        .send({ kind: 'CUSTOMER', name: 'client atlas' })
        .expect(409);
      await owner
        .post(`${base()}/counterparties`)
        .send({ kind: 'SUPPLIER', name: 'Client Atlas' })
        .expect(201);
      await owner
        .patch(`${base()}/counterparties/${customer}`)
        .send({ archived: true })
        .expect(200);
      await createDoc(invoice(), 400);
      const active = (await owner.get(`${base()}/counterparties?kind=CUSTOMER`).expect(200))
        .body as Party[];
      expect(active).toHaveLength(0);
    });
  });

  describe('isolation et permissions', () => {
    it('une autre organisation ne voit ni n’utilise les documents ni les tiers', async () => {
      const doc = await issued();
      const { client: other } = await signUp(app, 'other@souss.test');
      const otherOrg = await createOrganization(other, 'Souss SARL');
      await other.get(`/api/v1/orgs/${otherOrg}/documents/${doc.id}`).expect(404);
      await other.get(`/api/v1/orgs/${otherOrg}/counterparties/${customer}`).expect(404);
      await other
        .post(`/api/v1/orgs/${otherOrg}/documents`)
        .send(invoice({ counterpartyId: customer }))
        .expect(404);
      await other.get(`${base()}/documents`).expect(404);
    });

    it('un lecteur consulte mais ne crée ni n’encaisse', async () => {
      const doc = await issued();
      await owner
        .post(`${base()}/invitations`)
        .send({ email: 'viewer@atlas.test', role: 'VIEWER' })
        .expect(201);
      const { token } = await lastMail(app, 'viewer@atlas.test', 'invitation');
      const { client: viewer } = await signUp(app, 'viewer@atlas.test', { verify: false });
      await viewer.post('/api/v1/invitations/accept').send({ token }).expect(200);
      await viewer.get(`${base()}/documents?kind=INVOICE`).expect(200);
      await viewer
        .post(`${base()}/documents`)
        .send(invoice({ reference: 'V' }))
        .expect(403);
      await viewer
        .post(`${base()}/documents/${doc.id}/payments`)
        .send({ accountId: bank, date: '2026-03-10', amount: '1' })
        .expect(403);
    });

    it('trace émission, paiement et annulation dans le journal d’audit', async () => {
      const doc = await issued();
      await pay(doc.id, { amount: '10' });
      const actions = (
        await prisma.auditLog.findMany({
          where: { organizationId: orgId, entityId: doc.id },
          orderBy: { createdAt: 'asc' },
        })
      ).map((log) => log.action);
      expect(actions).toEqual(['document.created', 'document.issued', 'document.payment_recorded']);
    });
  });
});
