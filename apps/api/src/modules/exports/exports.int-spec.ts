import { type INestApplication } from '@nestjs/common';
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
import { PrismaService } from '../../infra/prisma/prisma.service';

type Client = Awaited<ReturnType<typeof signUp>>['client'];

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

describe('Sprint 6 — exports CSV et XLSX', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: Client;
  let orgId: string;
  let bank: string;

  const base = () => `/api/v1/orgs/${orgId}`;

  beforeAll(async () => {
    app = await createTestApp(testEnv());
    prisma = app.get(PrismaService);
  });
  beforeEach(async () => {
    await resetState(app);
    ({ client: owner } = await signUp(app, 'owner@atlas.test'));
    orgId = await createOrganization(owner);
    bank = (
      (
        await owner
          .post(`${base()}/accounts`)
          .send({
            name: 'Banque',
            type: 'BANK',
            currency: 'MAD',
            openingBalance: '0',
            openingBalanceDate: '2026-01-01',
          })
          .expect(201)
      ).body as { id: string }
    ).id;
    const tx = (body: Record<string, unknown>) =>
      owner
        .post(`${base()}/transactions`)
        .send({ accountId: bank, validate: true, ...body })
        .expect(201);
    await tx({ type: 'EXPENSE', date: '2026-03-05', description: 'Loyer mars', amount: '8000.5' });
    await tx({
      type: 'INCOME',
      date: '2026-03-06',
      description: '=HYPERLINK("http://evil")',
      amount: '100',
    });
    await tx({ type: 'INCOME', date: '2026-04-01', description: 'Hors période', amount: '1' });
  });
  afterAll(async () => {
    await app.close();
  });

  it('exporte les transactions filtrées en CSV, montants signés et formules neutralisées', async () => {
    const res = await owner
      .get(`${base()}/exports/transactions?format=csv&dateTo=2026-03-31&locale=fr`)
      .expect(200);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toMatch(
      /attachment; filename="financepilot-transactions-\d{4}-\d{2}-\d{2}\.csv"/,
    );
    expect(res.headers['cache-control']).toBe('no-store');
    const lines = res.text.replace(/^\W/, '').split('\r\n');
    expect(lines[0]).toBe(
      'Date;Libellé;Type;Statut;Montant;Devise;Compte;Catégorie;Tiers;Référence;Facture;Source;Motif d’annulation',
    );
    expect(lines[1]).toBe('2026-03-05;Loyer mars;Dépense;Validée;-8000.50;MAD;Banque;;;;;Saisie;');
    expect(lines[2]).toContain(`;"'=HYPERLINK(""http://evil"")";Revenu;`);
    expect(lines).toHaveLength(4); // en-tête, 2 lignes, ligne vide finale
    expect(
      await prisma.auditLog.count({ where: { organizationId: orgId, action: 'data.exported' } }),
    ).toBe(1);
  });

  it('exporte en XLSX avec une feuille d’informations, en anglais', async () => {
    const res = await owner
      .get(`${base()}/exports/transactions?format=xlsx&locale=en`)
      .buffer(true)
      .parse(binary)
      .expect(200);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body as ArrayBuffer);
    const sheet = workbook.getWorksheet('Transactions');
    expect(sheet?.getRow(1).getCell(2).value).toBe('Description');
    expect(sheet?.getRow(2).getCell(5).value).toBe(-8000.5);
    const info = workbook.getWorksheet('Infos');
    expect(info?.getCell('A1').value).toBe('Organization');
    expect(info?.getCell('B6').value).toBe('3');
  });

  it('exporte factures et tiers', async () => {
    const customer = (
      (
        await owner
          .post(`${base()}/counterparties`)
          .send({ kind: 'CUSTOMER', name: 'Client Atlas' })
          .expect(201)
      ).body as { id: string }
    ).id;
    await owner
      .post(`${base()}/documents`)
      .send({
        kind: 'INVOICE',
        counterpartyId: customer,
        reference: 'F-1',
        issueDate: '2026-03-01',
        dueDate: '2026-03-31',
        currency: 'MAD',
        subtotal: '1000',
        taxRate: '20',
      })
      .expect(201);
    const docs = await owner.get(`${base()}/exports/documents?kind=INVOICE`).expect(200);
    expect(docs.text.split('\r\n')[1]).toBe(
      'Facture client;F-1;Client Atlas;2026-03-01;2026-03-31;MAD;1000.00;20;200.00;1200.00;0.00;;Brouillon;;;',
    );
    const parties = await owner.get(`${base()}/exports/counterparties?kind=CUSTOMER`).expect(200);
    expect(parties.text.split('\r\n')[1]).toBe('Client;Client Atlas;;;;;;Non;;;;;0;0');
  });

  it('un analyste exporte, un lecteur non ; données invalides refusées', async () => {
    for (const role of ['ANALYST', 'VIEWER']) {
      const email = `${role.toLowerCase()}@atlas.test`;
      await owner.post(`${base()}/invitations`).send({ email, role }).expect(201);
      const { token } = await lastMail(app, email, 'invitation');
      const { client } = await signUp(app, email, { verify: false });
      await client.post('/api/v1/invitations/accept').send({ token }).expect(200);
      await client.get(`${base()}/exports/transactions`).expect(role === 'ANALYST' ? 200 : 403);
    }
    await owner.get(`${base()}/exports/transactions?format=pdf`).expect(400);
  });
});
