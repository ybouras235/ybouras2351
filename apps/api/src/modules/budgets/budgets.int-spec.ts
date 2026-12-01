import { type INestApplication } from '@nestjs/common';
import {
  type AgedBalanceDto,
  type BudgetAlertDto,
  type BudgetDetailDto,
  type BudgetSummaryDto,
} from '@financepilot/contracts';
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
const today = todayIn('Africa/Casablanca');
const shift = (days: number) => {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const monthStart = `${today.slice(0, 7)}-01`;

describe('Sprint 7 — créances, dettes et budgets', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: Client;
  let orgId: string;
  let bank: string;
  let customer: string;
  let supplier: string;
  const base = () => `/api/v1/orgs/${orgId}`;
  const post = async (path: string, body: Record<string, unknown>, status = 201) =>
    (await owner.post(`${base()}${path}`).send(body).expect(status)).body as {
      id: string;
      version: number;
    };
  const category = async (name: string) =>
    (
      (await owner.get(`${base()}/categories`).expect(200)).body as { id: string; name: string }[]
    ).find((c) => c.name === name)?.id ?? '';
  const issue = async (body: Record<string, unknown>) => {
    const doc = await post('/documents', { currency: 'MAD', taxRate: '20', ...body });
    await owner.post(`${base()}/documents/${doc.id}/issue`).expect(200);
    return doc.id;
  };

  beforeAll(async () => {
    app = await createTestApp(testEnv());
    prisma = app.get(PrismaService);
  });
  beforeEach(async () => {
    await resetState(app);
    ({ client: owner } = await signUp(app, 'owner@atlas.test'));
    orgId = await createOrganization(owner);
    bank = (
      await post('/accounts', {
        name: 'Banque',
        type: 'BANK',
        currency: 'MAD',
        openingBalance: '0',
        openingBalanceDate: '2025-01-01',
      })
    ).id;
    customer = (await post('/counterparties', { kind: 'CUSTOMER', name: 'Client Atlas' })).id;
    supplier = (await post('/counterparties', { kind: 'SUPPLIER', name: 'Fournisseur Rif' })).id;
  });
  afterAll(async () => {
    await app.close();
  });

  describe('balance âgée et échéancier', () => {
    it('classe les créances par ancienneté, déduit les paiements validés, convertit les devises', async () => {
      await post('/accounts', {
        name: 'Compte EUR',
        type: 'BANK',
        currency: 'EUR',
        openingBalance: '0',
        openingBalanceDate: '2025-01-01',
      });
      await post('/exchange-rates', { currency: 'EUR', rate: '10.80', rateDate: shift(-200) });
      await issue({
        counterpartyId: customer,
        kind: 'INVOICE',
        reference: 'A',
        issueDate: shift(-20),
        dueDate: shift(10),
        subtotal: '1000',
      }); // 1 200, non échue
      const partial = await issue({
        counterpartyId: customer,
        kind: 'INVOICE',
        reference: 'B',
        issueDate: shift(-40),
        dueDate: shift(-5),
        subtotal: '5000',
      }); // 6 000
      await post(`/documents/${partial}/payments`, {
        accountId: bank,
        date: shift(-1),
        amount: '2000',
        validate: true,
      }); // reste 4 000
      await issue({
        kind: 'INVOICE',
        reference: 'C',
        issueDate: shift(-80),
        dueDate: shift(-45),
        subtotal: '500',
      }); // 600, sans client
      await issue({
        counterpartyId: customer,
        kind: 'INVOICE',
        reference: 'D',
        issueDate: shift(-150),
        dueDate: shift(-100),
        currency: 'EUR',
        subtotal: '100',
      }); // 120 EUR = 1 296 MAD
      const paid = await issue({
        counterpartyId: customer,
        kind: 'INVOICE',
        reference: 'E',
        issueDate: shift(-10),
        dueDate: shift(5),
        subtotal: '100',
      });
      await post(`/documents/${paid}/payments`, {
        accountId: bank,
        date: shift(-1),
        amount: '120',
        validate: true,
      }); // soldée : exclue

      const data = (await owner.get(`${base()}/aged-balance?kind=INVOICE`).expect(200))
        .body as AgedBalanceDto;
      expect(data.asOf).toBe(today);
      expect(data.total).toBe('7096.00');
      expect(data.aging.map((b) => [b.key, b.converted, b.count])).toEqual([
        ['notDue', '1200.00', 1],
        ['d1to30', '4000.00', 1],
        ['d31to60', '600.00', 1],
        ['d61to90', '0.00', 0],
        ['over90', '1296.00', 1],
      ]);
      expect(data.aging.find((b) => b.key === 'over90')?.amounts).toEqual([
        { currency: 'EUR', amount: '120.00' },
      ]);
      expect(
        data.byCounterparty.map((c) => [c.counterparty?.name ?? null, c.total, c.count]),
      ).toEqual([
        ['Client Atlas', '6496.00', 3],
        [null, '600.00', 1],
      ]);
      expect(data.documents.map((d) => [d.reference, d.daysPastDue, d.remaining])).toEqual([
        ['D', 100, '120.00'],
        ['C', 45, '600.00'],
        ['B', 5, '4000.00'],
        ['A', -10, '1200.00'],
      ]);
    });

    it('échéancier des dettes fournisseurs : en retard et paiements à venir', async () => {
      await issue({
        counterpartyId: supplier,
        kind: 'BILL',
        reference: 'F1',
        issueDate: shift(-30),
        dueDate: shift(-2),
        subtotal: '1000',
      });
      await issue({
        counterpartyId: supplier,
        kind: 'BILL',
        reference: 'F2',
        issueDate: shift(-5),
        dueDate: shift(3),
        subtotal: '2000',
      });
      await issue({
        counterpartyId: supplier,
        kind: 'BILL',
        reference: 'F3',
        issueDate: shift(-5),
        dueDate: shift(20),
        subtotal: '3000',
      });
      await issue({
        counterpartyId: supplier,
        kind: 'BILL',
        reference: 'F4',
        issueDate: shift(-5),
        dueDate: shift(90),
        subtotal: '4000',
      });
      const data = (await owner.get(`${base()}/aged-balance?kind=BILL`).expect(200))
        .body as AgedBalanceDto;
      expect(data.schedule.map((b) => [b.key, b.converted])).toEqual([
        ['overdue', '1200.00'],
        ['next7', '2400.00'],
        ['d8to30', '3600.00'],
        ['d31to60', '0.00'],
        ['later', '4800.00'],
      ]);
      // Une autre organisation ne voit rien.
      const { client: other } = await signUp(app, 'other@souss.test');
      const otherOrg = await createOrganization(other, 'Souss SARL');
      const empty = (await other.get(`/api/v1/orgs/${otherOrg}/aged-balance?kind=BILL`).expect(200))
        .body as AgedBalanceDto;
      expect(empty.documents).toHaveLength(0);
    });
  });

  describe('budgets', () => {
    let rent: string;
    let salaries: string;
    let sales: string;
    const budgetPath = (id: string) => `${base()}/budgets/${id}`;
    const setLines = (
      b: { id: string; version: number },
      lines: { categoryId: string; amounts: string[] }[],
      status = 200,
    ) =>
      owner
        .put(`${budgetPath(b.id)}/lines`)
        .send({ version: b.version, lines })
        .expect(status);
    const months = (value: string) => Array.from({ length: 12 }, () => value);

    beforeEach(async () => {
      rent = await category('Loyer');
      salaries = await category('Salaires et charges sociales');
      sales = await category('Ventes de marchandises');
    });

    it('compare le réel au budget, avec écarts, sous-catégories et alertes', async () => {
      const budget = await post('/budgets', {
        name: 'Budget 12 mois',
        periodicity: 'MONTHLY',
        startDate: monthStart,
      });
      await setLines(budget, [
        { categoryId: rent, amounts: months('10000') },
        { categoryId: salaries, amounts: months('5000') },
        { categoryId: sales, amounts: months('50000') },
      ]);
      const draft = (await owner.get(budgetPath(budget.id)).expect(200)).body as BudgetDetailDto;
      await owner.post(`${budgetPath(budget.id)}/activate`).expect(200);

      // Réel de la période en cours : loyer 9 500 + sous-catégorie 300, salaires 6 000, ventes 20 000 HT.
      const warehouse = await post('/categories', {
        kind: 'EXPENSE',
        name: 'Loyer entrepôt',
        pnlClass: 'OPERATING_EXPENSE',
        parentId: rent,
        color: '#475569',
      });
      const tx = (body: Record<string, unknown>) =>
        post('/transactions', { accountId: bank, date: today, validate: true, ...body });
      await tx({ type: 'EXPENSE', description: 'Loyer', amount: '9500', categoryId: rent });
      await tx({
        type: 'EXPENSE',
        description: 'Loyer entrepôt',
        amount: '300',
        categoryId: warehouse.id,
      });
      await tx({ type: 'EXPENSE', description: 'Salaires', amount: '6000', categoryId: salaries });
      await tx({
        type: 'EXPENSE',
        description: 'Brouillon',
        amount: '99999',
        categoryId: salaries,
        validate: false,
      });
      await issue({
        counterpartyId: customer,
        kind: 'INVOICE',
        categoryId: sales,
        reference: 'V1',
        issueDate: today,
        dueDate: shift(30),
        subtotal: '20000',
      });

      const detail = (await owner.get(budgetPath(budget.id)).expect(200)).body as BudgetDetailDto;
      expect(detail).toMatchObject({ status: 'ACTIVE', currentPeriod: 0, currency: 'MAD' });
      expect(detail.periods).toHaveLength(12);
      expect(draft.lines).toHaveLength(3);
      const line = (id: string) => detail.lines.find((l) => l.category.id === id);
      expect(line(rent)?.periods[0]).toEqual({
        budget: '10000.00',
        actual: '9800.00',
        variance: '-200.00',
        ratio: '0.9800',
        status: 'WARNING',
      });
      expect(line(salaries)?.periods[0]).toMatchObject({
        actual: '6000.00',
        variance: '1000.00',
        ratio: '1.2000',
        status: 'OVER',
      });
      expect(line(sales)?.periods[0]).toMatchObject({ actual: '20000.00', status: 'ON_TRACK' });
      expect(line(rent)?.total).toMatchObject({ budget: '120000.00', actual: '9800.00' });
      expect(detail.totals.EXPENSE[0]).toMatchObject({
        budget: '15000.00',
        actual: '15800.00',
        status: 'OVER',
      });
      expect(detail.totalsAll.INCOME).toMatchObject({ budget: '600000.00', actual: '20000.00' });

      const alerts = (await owner.get(`${base()}/budgets/alerts`).expect(200))
        .body as BudgetAlertDto[];
      expect(alerts.map((a) => [a.category.name, a.cell.status])).toEqual([
        ['Salaires et charges sociales', 'OVER'],
        ['Loyer', 'WARNING'],
      ]);
      const list = (await owner.get(`${base()}/budgets`).expect(200)).body as BudgetSummaryDto[];
      expect(list[0]).toMatchObject({
        alerts: 2,
        expenseBudget: '180000.00',
        expenseActual: '15800.00',
      });
    });

    it('cycle de vie : brouillon, activation, révision, archivage, suppression', async () => {
      const budget = await post('/budgets', {
        name: 'Budget annuel',
        periodicity: 'QUARTERLY',
        startDate: monthStart,
      });
      await setLines(budget, [{ categoryId: rent, amounts: ['1', '2', '3'] }], 400);
      await setLines(budget, [{ categoryId: rent, amounts: ['30000', '30000', '30000', '30000'] }]);
      const sub = await post('/categories', {
        kind: 'EXPENSE',
        name: 'Sous-loyer',
        pnlClass: 'OPERATING_EXPENSE',
        parentId: rent,
        color: '#475569',
      });
      const current = (await owner.get(budgetPath(budget.id)).expect(200)).body as BudgetDetailDto;
      const both = await setLines(
        current,
        [
          { categoryId: rent, amounts: months('1').slice(0, 4) },
          { categoryId: sub.id, amounts: months('1').slice(0, 4) },
        ],
        400,
      );
      expect((both.body as { code: string }).code).toBe('BUDGET_PARENT_AND_CHILD');
      await setLines({ id: budget.id, version: 1 }, [], 409); // version périmée

      await owner.post(`${budgetPath(budget.id)}/activate`).expect(200);
      const active = (await owner.get(budgetPath(budget.id)).expect(200)).body as BudgetDetailDto;
      await setLines(active, [], 409);

      const revision = (await owner.post(`${budgetPath(budget.id)}/revise`).expect(201))
        .body as BudgetDetailDto;
      expect(revision).toMatchObject({ status: 'DRAFT', revisionOf: budget.id, revisionNumber: 2 });
      expect(revision.lines[0]?.total.budget).toBe('120000.00');
      await setLines(revision, [
        { categoryId: rent, amounts: ['35000', '35000', '35000', '35000'] },
      ]);
      await owner.post(`${budgetPath(revision.id)}/activate`).expect(200);
      const original = (await owner.get(budgetPath(budget.id)).expect(200)).body as BudgetDetailDto;
      expect(original.status).toBe('ARCHIVED');
      const visible = (await owner.get(`${base()}/budgets`).expect(200)).body as BudgetSummaryDto[];
      expect(visible.map((b) => [b.id, b.status])).toEqual([[revision.id, 'ACTIVE']]);

      await owner.delete(budgetPath(revision.id)).expect(409);
      const draft = await post('/budgets', {
        name: 'Brouillon',
        periodicity: 'YEARLY',
        startDate: '2027-01-01',
      });
      await owner.delete(budgetPath(draft.id)).expect(204);
      await owner.post(`${budgetPath(revision.id)}/archive`).expect(200);
      const actions = (
        await prisma.auditLog.findMany({ where: { organizationId: orgId, entityType: 'budget' } })
      ).map((a) => a.action);
      expect(new Set(actions)).toEqual(
        new Set([
          'budget.created',
          'budget.lines_updated',
          'budget.activated',
          'budget.revised',
          'budget.archived',
          'budget.deleted',
        ]),
      );
    });

    it('un comptable consulte mais ne modifie pas les budgets ; isolation', async () => {
      const budget = await post('/budgets', {
        name: 'Budget',
        periodicity: 'YEARLY',
        startDate: monthStart,
      });
      await owner
        .post(`${base()}/invitations`)
        .send({ email: 'compta@atlas.test', role: 'ACCOUNTANT' })
        .expect(201);
      const { token } = await lastMail(app, 'compta@atlas.test', 'invitation');
      const { client: accountant } = await signUp(app, 'compta@atlas.test', { verify: false });
      await accountant.post('/api/v1/invitations/accept').send({ token }).expect(200);
      await accountant.get(budgetPath(budget.id)).expect(200);
      await accountant
        .post(`${base()}/budgets`)
        .send({ name: 'x', periodicity: 'YEARLY', startDate: monthStart })
        .expect(403);
      const { client: other } = await signUp(app, 'other@souss.test');
      const otherOrg = await createOrganization(other, 'Souss SARL');
      await other.get(`/api/v1/orgs/${otherOrg}/budgets/${budget.id}`).expect(404);
    });
  });
});
