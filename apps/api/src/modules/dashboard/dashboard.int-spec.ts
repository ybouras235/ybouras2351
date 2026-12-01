import { type INestApplication } from '@nestjs/common';
import { type DashboardDto, type KpiDto } from '@financepilot/contracts';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  createOrganization,
  createTestApp,
  lastMail,
  resetState,
  signUp,
} from '../../../test/helpers/create-test-app';
import { testEnv } from '../../../test/test-env';

type Client = Awaited<ReturnType<typeof signUp>>['client'];

/**
 * Scénario chiffré à la main (mars 2026, comparé à février 2026). Montants en MAD sauf mention.
 *
 * Février : revenu non rattaché 8 000 ; revenu de 50 EUR sans taux à sa date (exclu).
 * Mars : facture HT 10 000 (TTC 12 000) encaissée en totalité ; revenu non rattaché 2 000 ;
 *   revenu de 100 EUR au taux 10,80 (1 080) ; facture fournisseur HT 4 000 (coût direct,
 *   TTC 4 800) payée 2 000 ; loyer 1 500 ; transfert banque → caisse 500 ; une dépense en
 *   brouillon et une dépense annulée (exclues).
 */
describe('Sprint 5 — tableau de bord', () => {
  let app: INestApplication;
  let owner: Client;
  let orgId: string;
  let bank: string;
  let cash: string;
  let euro: string;

  const base = () => `/api/v1/orgs/${orgId}`;
  const post = async (path: string, body: Record<string, unknown>, status = 201) =>
    (await owner.post(`${base()}${path}`).send(body).expect(status)).body as {
      id: string;
      payments?: unknown[];
    };
  const category = async (name: string) =>
    (
      (await owner.get(`${base()}/categories`).expect(200)).body as { id: string; name: string }[]
    ).find((c) => c.name === name)?.id ?? '';
  const dashboard = async (query: string) =>
    (await owner.get(`${base()}/dashboard?${query}`).expect(200)).body as DashboardDto;
  const kpi = (data: DashboardDto, key: string) => data.kpis.find((k) => k.key === key) as KpiDto;
  const march = 'period=custom&from=2026-03-01&to=2026-03-31';

  beforeAll(async () => {
    app = await createTestApp(testEnv());
  });
  beforeEach(async () => {
    await resetState(app);
    ({ client: owner } = await signUp(app, 'owner@atlas.test'));
    orgId = await createOrganization(owner);
    const account = async (name: string, currency: string, openingBalance: string, type = 'BANK') =>
      (
        await post('/accounts', {
          name,
          type,
          currency,
          openingBalance,
          openingBalanceDate: '2026-01-01',
        })
      ).id;
    bank = await account('Banque', 'MAD', '50000');
    cash = await account('Caisse', 'MAD', '0', 'CASH');
    euro = await account('Compte EUR', 'EUR', '0');
    await post('/exchange-rates', { currency: 'EUR', rate: '10.80', rateDate: '2026-03-01' });

    const sales = await category('Ventes de marchandises');
    const purchases = await category('Achats de marchandises');
    const rent = await category('Loyer');
    const tx = (body: Record<string, unknown>) =>
      post('/transactions', { accountId: bank, validate: true, ...body });

    await tx({
      type: 'INCOME',
      date: '2026-02-10',
      description: 'Vente février',
      amount: '8000',
      categoryId: sales,
    });
    await tx({
      type: 'INCOME',
      accountId: euro,
      date: '2026-02-20',
      description: 'Vente EUR février',
      amount: '50',
    });

    const customer = (await post('/counterparties', { kind: 'CUSTOMER', name: 'Client Atlas' })).id;
    const supplier = (await post('/counterparties', { kind: 'SUPPLIER', name: 'Fournisseur Rif' }))
      .id;
    const invoice = await post('/documents', {
      kind: 'INVOICE',
      counterpartyId: customer,
      categoryId: sales,
      reference: 'F-1',
      issueDate: '2026-03-05',
      dueDate: '2026-04-05',
      currency: 'MAD',
      subtotal: '10000',
      taxRate: '20',
    });
    await owner.post(`${base()}/documents/${invoice.id}/issue`).expect(200);
    await post(`/documents/${invoice.id}/payments`, {
      accountId: bank,
      date: '2026-03-10',
      amount: '12000',
      validate: true,
    });
    const bill = await post('/documents', {
      kind: 'BILL',
      counterpartyId: supplier,
      categoryId: purchases,
      reference: 'A-1',
      issueDate: '2026-03-06',
      dueDate: '2026-04-15',
      currency: 'MAD',
      subtotal: '4000',
      taxRate: '20',
    });
    await owner.post(`${base()}/documents/${bill.id}/issue`).expect(200);
    await post(`/documents/${bill.id}/payments`, {
      accountId: bank,
      date: '2026-03-12',
      amount: '2000',
      validate: true,
    });

    await tx({ type: 'INCOME', date: '2026-03-15', description: 'Vente comptoir', amount: '2000' });
    await tx({
      type: 'INCOME',
      accountId: euro,
      date: '2026-03-15',
      description: 'Vente EUR',
      amount: '100',
      categoryId: sales,
    });
    await tx({
      type: 'EXPENSE',
      date: '2026-03-20',
      description: 'Loyer mars',
      amount: '1500',
      categoryId: rent,
    });
    await tx({
      type: 'EXPENSE',
      date: '2026-03-21',
      description: 'Brouillon',
      amount: '999',
      validate: false,
    });
    const voided = await tx({
      type: 'EXPENSE',
      date: '2026-03-22',
      description: 'Erreur',
      amount: '777',
    });
    await owner
      .post(`${base()}/transactions/${voided.id}/void`)
      .send({ reason: 'Erreur' })
      .expect(200);
    await post('/transfers', {
      fromAccountId: bank,
      toAccountId: cash,
      date: '2026-03-25',
      description: 'Alimentation caisse',
      amount: '500',
      validate: true,
    });
  });
  afterAll(async () => {
    await app.close();
  });

  it('CA en base engagement HT, sans double comptage des encaissements', async () => {
    const data = await dashboard(march);
    expect(data.period).toEqual({ key: 'custom', from: '2026-03-01', to: '2026-03-31' });
    expect(data.previous).toEqual({ from: '2026-01-29', to: '2026-02-28' });
    // 10 000 (facture HT) + 2 000 + 100 EUR × 10,80 ; l'encaissement de 12 000 n'est pas recompté.
    expect(kpi(data, 'revenue')).toMatchObject({
      value: '13080.00',
      previous: '8000.00',
      change: '0.6350',
    });
    expect(kpi(data, 'revenueGrowth').value).toBe('0.6350');
    expect(kpi(data, 'expenses').value).toBe('5500.00');
    expect(kpi(data, 'grossProfit').value).toBe('9080.00');
    expect(kpi(data, 'operatingProfit').value).toBe('7580.00');
    expect(kpi(data, 'netProfit').value).toBe('7580.00');
    expect(kpi(data, 'grossMargin').value).toBe('0.6942');
    expect(kpi(data, 'netMargin').value).toBe('0.5795');
    expect(data.hasCostOfSales).toBe(true);
  });

  it('flux de trésorerie TTC, hors transferts, brouillons et annulations', async () => {
    const data = await dashboard(march);
    expect(kpi(data, 'cashIn').value).toBe('15080.00');
    expect(kpi(data, 'cashOut').value).toBe('3500.00');
    expect(kpi(data, 'netCashFlow').value).toBe('11580.00');
    // Banque 68 000 + caisse 500 + 150 EUR × 10,80.
    expect(kpi(data, 'cashAvailable')).toMatchObject({ value: '70120.00', asOf: '2026-03-31' });
    // Fin février : les 50 EUR n'ont pas de taux, la valeur est signalée incomplète.
    expect(kpi(data, 'cashAvailable').previous).toBe('58000.00');
  });

  it('exclut et signale les montants sans taux de change à leur date', async () => {
    const february = await dashboard('period=custom&from=2026-02-01&to=2026-02-28&compare=none');
    expect(kpi(february, 'revenue')).toMatchObject({
      value: '8000.00',
      incomplete: true,
      previous: null,
    });
    expect(february.unconvertedCurrencies).toEqual(['EUR']);
    expect(february.previous).toBeNull();
    expect(kpi(february, 'grossProfit')).toMatchObject({
      value: null,
      unavailableReason: 'NO_COST_OF_SALES',
    });
  });

  it('créances et dettes restant dues à ce jour, TTC, avec le retard', async () => {
    const data = await dashboard(march);
    expect(data.receivables).toEqual({ total: '0.00', overdue: '0.00', overdueCount: 0 });
    expect(data.payables).toEqual({ total: '2800.00', overdue: '2800.00', overdueCount: 1 });
    expect(kpi(data, 'payables').value).toBe('2800.00');
    expect(kpi(data, 'liquidityRatio').unavailableReason).toBe('NOT_SUPPORTED');
  });

  it('séries par jour et ventilations par catégorie et par client', async () => {
    const data = await dashboard(march);
    expect(data.granularity).toBe('day');
    expect(data.series).toHaveLength(31);
    expect(data.series.find((b) => b.start === '2026-03-05')).toMatchObject({
      revenue: '10000.00',
      expenses: '0.00',
    });
    expect(data.series.find((b) => b.start === '2026-03-31')?.cash).toBe('70120.00');
    expect(data.expensesByCategory.map((r) => [r.name, r.amount])).toEqual([
      ['Achats de marchandises', '4000.00'],
      ['Loyer', '1500.00'],
    ]);
    expect(data.revenueByCustomer).toEqual([
      {
        id: expect.any(String) as string,
        type: 'item',
        name: 'Client Atlas',
        color: null,
        amount: '10000.00',
      },
      { id: null, type: 'none', name: null, color: null, amount: '3080.00' },
    ]);
  });

  it('accepte les périodes calendaires et refuse une période invalide', async () => {
    const year = await dashboard('period=year');
    expect(year.granularity).toBe('month');
    expect(year.series).toHaveLength(12);
    await owner.get(`${base()}/dashboard?period=custom`).expect(400);
    await owner.get(`${base()}/dashboard?period=decade`).expect(400);
  });

  it('un lecteur consulte le tableau de bord', async () => {
    await owner
      .post(`${base()}/invitations`)
      .send({ email: 'viewer@atlas.test', role: 'VIEWER' })
      .expect(201);
    const { token } = await lastMail(app, 'viewer@atlas.test', 'invitation');
    const { client: viewer } = await signUp(app, 'viewer@atlas.test', { verify: false });
    await viewer.post('/api/v1/invitations/accept').send({ token }).expect(200);
    const data = (await viewer.get(`${base()}/dashboard?${march}`).expect(200))
      .body as DashboardDto;
    expect(kpi(data, 'revenue').value).toBe('13080.00');
  });
});
