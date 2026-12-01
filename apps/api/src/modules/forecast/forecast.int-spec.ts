import { type INestApplication } from '@nestjs/common';
import { type ForecastDto, type ReportDto } from '@financepilot/contracts';
import ExcelJS from 'exceljs';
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

type Client = Awaited<ReturnType<typeof signUp>>['client'];
const today = todayIn('Africa/Casablanca');
const shift = (days: number) => {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const binary = (
  res: { on: (e: string, cb: (chunk?: Buffer) => void) => void },
  done: (err: Error | null, body: Buffer) => void,
) => {
  const chunks: Buffer[] = [];
  res.on('data', (chunk) => {
    if (chunk) chunks.push(chunk);
  });
  res.on('end', () => {
    done(null, Buffer.concat(chunks));
  });
};

/**
 * Scénario chiffré à la main. Solde du jour : 10 000 − 9 000 (loyer, il y a 30 j) + 4 500 (vente
 * comptoir, il y a 10 j) = 5 500. Estimations : 4 500 ÷ 90 = 50 / jour en entrée, 9 000 ÷ 90 = 100 /
 * jour en sortie. Échéances : créance 1 200 à J+10, créance 600 en retard de 20 j, créance 1 200
 * en retard de 100 j, dette 2 400 à J+5, dépense validée datée de J+20 : 1 000.
 */
describe('Sprint 8 — prévision de trésorerie et rapports', () => {
  let app: INestApplication;
  let owner: Client;
  let orgId: string;
  let bank: string;
  const base = () => `/api/v1/orgs/${orgId}`;
  const post = async (path: string, body: Record<string, unknown>) =>
    (await owner.post(`${base()}${path}`).send(body).expect(201)).body as { id: string };
  const issue = async (body: Record<string, unknown>) => {
    const doc = await post('/documents', {
      currency: 'MAD',
      taxRate: '20',
      issueDate: shift(-120),
      ...body,
    });
    await owner.post(`${base()}/documents/${doc.id}/issue`).expect(200);
  };
  const category = async (name: string) =>
    (
      (await owner.get(`${base()}/categories`).expect(200)).body as { id: string; name: string }[]
    ).find((c) => c.name === name)?.id ?? '';

  beforeAll(async () => {
    app = await createTestApp(testEnv());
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
        openingBalance: '10000',
        openingBalanceDate: '2025-01-01',
      })
    ).id;
    const tx = (body: Record<string, unknown>) =>
      post('/transactions', { accountId: bank, validate: true, ...body });
    await tx({
      type: 'EXPENSE',
      date: shift(-30),
      description: 'Loyer',
      amount: '9000',
      categoryId: await category('Loyer'),
    });
    await tx({ type: 'INCOME', date: shift(-10), description: 'Vente comptoir', amount: '4500' });
    await tx({
      type: 'EXPENSE',
      date: shift(20),
      description: 'Assurance annuelle',
      amount: '1000',
    });
    await issue({ kind: 'INVOICE', reference: 'F1', dueDate: shift(10), subtotal: '1000' });
    await issue({ kind: 'INVOICE', reference: 'F2', dueDate: shift(-20), subtotal: '500' });
    await issue({ kind: 'INVOICE', reference: 'F3', dueDate: shift(-100), subtotal: '1000' });
    await issue({ kind: 'BILL', reference: 'A1', dueDate: shift(5), subtotal: '2000' });
  });
  afterAll(async () => {
    await app.close();
  });

  it('distingue réel, échéances connues et estimations, en trois scénarios', async () => {
    await owner.patch(base()).send({ lowCashThreshold: '1000' }).expect(200);
    const data = (await owner.get(`${base()}/cash-forecast?horizon=30`).expect(200))
      .body as ForecastDto;
    expect(data).toMatchObject({
      today,
      to: shift(30),
      startBalance: '5500.00',
      threshold: '1000.00',
    });
    expect(data.estimateBasis).toMatchObject({ dailyIn: '50.00', dailyOut: '100.00' });
    const scenario = (key: string) => data.scenarios.find((s) => s.key === key);
    expect(scenario('central')).toMatchObject({
      knownIn: '3000.00',
      knownOut: '3400.00',
      estimatedIn: '1500.00',
      estimatedOut: '3000.00',
      endBalance: '3600.00',
    });
    expect(scenario('optimistic')).toMatchObject({
      knownIn: '3000.00',
      estimatedIn: '1650.00',
      estimatedOut: '2700.00',
      endBalance: '4050.00',
      lowBalanceDate: null,
    });
    // Prudent : la créance à J+10 glisse au-delà de l'horizon, celle de plus de 90 jours est écartée.
    expect(scenario('prudent')).toMatchObject({
      knownIn: '600.00',
      knownOut: '3400.00',
      endBalance: '600.00',
    });
    expect(scenario('prudent')?.lowBalanceDate).not.toBeNull();
    expect(
      data.points.filter((p) => p.actual !== null && p.central === null).length,
    ).toBeGreaterThan(20);
    expect(data.points.at(-1)).toMatchObject({ date: shift(30), central: '3600.00', actual: null });
    expect(data.knownItems.map((i) => [i.kind, i.converted, i.overdue])).toEqual([
      ['receivable', '1200.00', true],
      ['receivable', '600.00', true],
      ['payable', '-2400.00', false],
      ['receivable', '1200.00', false],
      ['scheduled', '-1000.00', false],
    ]);
    await owner.get(`${base()}/cash-forecast?horizon=custom&to=${shift(400)}`).expect(400);
    await owner.get(`${base()}/cash-forecast?horizon=custom`).expect(400);
  });

  it('rapports : aperçu JSON, CSV, XLSX et PDF (français et arabe)', async () => {
    const summary = (
      await owner
        .get(`${base()}/reports/summary?period=custom&from=${shift(-40)}&to=${today}`)
        .expect(200)
    ).body as ReportDto;
    expect(summary).toMatchObject({ type: 'summary', title: 'Résumé financier', currency: 'MAD' });
    expect(summary.periodLabel).toMatch(/^du .+ au .+$/);
    expect(summary.sections[0]?.rows).toHaveLength(16);

    const pnl = (
      await owner
        .get(`${base()}/reports/profitAndLoss?period=custom&from=${shift(-40)}&to=${today}`)
        .expect(200)
    ).body as ReportDto;
    expect(pnl.sections[0]?.total?.[1]).toEqual({ kind: 'amount', value: '-4500.00' });
    expect(pnl.sections[0]?.rows[0]?.[1]).toEqual({ kind: 'amount', value: '4500.00' });

    const csv = await owner
      .get(`${base()}/reports/cashFlow?period=custom&from=${shift(-40)}&to=${today}&format=csv`)
      .expect(200);
    expect(csv.headers['content-disposition']).toContain('financepilot-flux-de-tresorerie-');
    expect(csv.text).toContain('Flux de trésorerie');
    expect(csv.text).toMatch(/Total;4500\.00;9000\.00;-4500\.00;5500\.00/);

    const xlsx = await owner
      .get(`${base()}/reports/receivables?format=xlsx&locale=en`)
      .buffer(true)
      .parse(binary)
      .expect(200);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(xlsx.body as ArrayBuffer);
    expect(workbook.worksheets.map((w) => w.name)).toEqual([
      'By bucket',
      'Invoice detail',
      'Infos',
    ]);
    expect(workbook.getWorksheet('By bucket')?.getRow(2).getCell(1).value).toBe('Not due');

    for (const locale of ['fr', 'ar']) {
      const pdf = await owner
        .get(`${base()}/reports/summary?format=pdf&locale=${locale}`)
        .buffer(true)
        .parse(binary)
        .expect(200);
      expect(pdf.headers['content-type']).toBe('application/pdf');
      expect((pdf.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
      expect((pdf.body as Buffer).length).toBeGreaterThan(5000);
    }
    const noBudget = await owner.get(`${base()}/reports/budgetVsActual`).expect(404);
    expect((noBudget.body as { code: string }).code).toBe('REPORT_NO_BUDGET');
  }, 60_000);

  it('un lecteur consulte les rapports mais ne les exporte pas', async () => {
    await owner
      .post(`${base()}/invitations`)
      .send({ email: 'viewer@atlas.test', role: 'VIEWER' })
      .expect(201);
    const { token } = await lastMail(app, 'viewer@atlas.test', 'invitation');
    const { client: viewer } = await signUp(app, 'viewer@atlas.test', { verify: false });
    await viewer.post('/api/v1/invitations/accept').send({ token }).expect(200);
    await viewer.get(`${base()}/reports/payables`).expect(200);
    await viewer.get(`${base()}/reports/payables?format=csv`).expect(403);
    await viewer.get(`${base()}/cash-forecast`).expect(200);
    await viewer.get(`${base()}/reports/unknown`).expect(400);
  });
});
