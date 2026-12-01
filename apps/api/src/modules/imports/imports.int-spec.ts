import { type INestApplication } from '@nestjs/common';
import {
  type ImportBatchDto,
  type ImportRowListDto,
  MAX_IMPORT_ROWS,
} from '@financepilot/contracts';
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

/** Relevé bancaire type : « ; », virgule décimale, encodage Windows-1252, une ligne en double. */
const STATEMENT = [
  'Date opération;Libellé;Montant;Référence;Catégorie',
  '05/03/2026;Loyer mars;-8 000,00;;Loyer',
  '06/03/2026;Vente comptoir;1 250,50;T-1;Ventes de marchandises',
  '07/03/2026;Frais bancaires;-45,00;;Catégorie inconnue',
  '31/02/2026;Date impossible;100,00;;',
  '08/03/2026;;50,00;;',
  '09/03/2026;Électricité;-1 200,00;;',
  '06/03/2026;Vente comptoir;1 250,50;T-1;Ventes de marchandises',
].join('\r\n');
const latin1 = (text: string) => Buffer.from(text, 'latin1');

describe('Sprint 6 — import de transactions', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let owner: Client;
  let orgId: string;
  let bank: string;

  const base = () => `/api/v1/orgs/${orgId}`;
  const upload = async (content: Buffer, name: string, status = 201) =>
    (await owner.post(`${base()}/imports`).attach('file', content, name).expect(status))
      .body as ImportBatchDto & { code?: string };
  const mapping = (overrides: Record<string, unknown> = {}) => ({
    accountId: bank,
    columns: { date: 0, description: 1, amount: 2, reference: 3, category: 4 },
    dateFormat: 'DD/MM/YYYY',
    decimalSeparator: ',',
    amountMode: 'signed',
    ...overrides,
  });
  const map = async (id: string, body = mapping(), status = 200) =>
    (await owner.put(`${base()}/imports/${id}/mapping`).send(body).expect(status))
      .body as ImportBatchDto;
  const rows = async (id: string, filter = 'all') =>
    (await owner.get(`${base()}/imports/${id}/rows?filter=${filter}`).expect(200))
      .body as ImportRowListDto;
  const balance = async () =>
    ((await owner.get(`${base()}/accounts/${bank}`).expect(200)).body as { balance: string })
      .balance;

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
            openingBalance: '10000',
            openingBalanceDate: '2026-01-01',
          })
          .expect(201)
      ).body as { id: string }
    ).id;
  });
  afterAll(async () => {
    await app.close();
  });

  it('lit le fichier et propose l’association des colonnes', async () => {
    const batch = await upload(latin1(STATEMENT), 'releve.csv');
    expect(batch).toMatchObject({
      format: 'CSV',
      status: 'PARSED',
      rowCount: 7,
      summary: null,
      fileName: 'releve.csv',
    });
    expect(batch.headers).toEqual([
      'Date opération',
      'Libellé',
      'Montant',
      'Référence',
      'Catégorie',
    ]);
    expect(batch.sample).toHaveLength(5);
    expect(batch.sample[4]).toEqual(['08/03/2026', null, '50,00', null, null]);
    expect(batch.suggestion).toEqual({
      columns: {
        date: 0,
        description: 1,
        amount: 2,
        debit: null,
        credit: null,
        reference: 3,
        category: 4,
        counterparty: null,
      },
      amountMode: 'signed',
      dateFormat: 'DD/MM/YYYY',
      decimalSeparator: ',',
    });
  });

  it('vérifie chaque ligne, détecte les doublons, importe en brouillon puis valide le lot', async () => {
    // Une transaction déjà saisie, identique à la ligne « Électricité ».
    await owner
      .post(`${base()}/transactions`)
      .send({
        type: 'EXPENSE',
        accountId: bank,
        date: '2026-03-09',
        description: 'electricite',
        amount: '1200',
        validate: true,
      })
      .expect(201);
    const batch = await upload(latin1(STATEMENT), 'releve.csv');
    const previewed = await map(batch.id);
    expect(previewed.status).toBe('PREVIEWED');
    expect(previewed.summary).toEqual({
      valid: 5,
      invalid: 2,
      duplicates: 2,
      toImport: 3,
      imported: 0,
    });

    const invalid = await rows(batch.id, 'invalid');
    expect(invalid.data.map((r) => [r.rowNumber, r.errors])).toEqual([
      [5, ['DATE_INVALID']],
      [6, ['DESCRIPTION_MISSING']],
    ]);
    const duplicates = await rows(batch.id, 'duplicates');
    expect(
      duplicates.data.map((r) => [
        r.rowNumber,
        r.decision,
        r.duplicate?.row ?? null,
        Boolean(r.duplicate?.transactionId),
      ]),
    ).toEqual([
      [7, 'SKIP', null, true],
      [8, 'SKIP', 3, false],
    ]);
    const all = await rows(batch.id);
    expect(all.data.find((r) => r.rowNumber === 4)).toMatchObject({
      warnings: ['CATEGORY_NOT_FOUND'],
      normalized: { amount: '45.0000', direction: 'OUT', category: null },
    });

    // L'utilisateur décide d'importer quand même la ligne répétée dans le fichier.
    const repeated = duplicates.data.find((r) => r.rowNumber === 8);
    await owner
      .patch(`${base()}/imports/${batch.id}/rows/${repeated?.id ?? ''}`)
      .send({ decision: 'IMPORT' })
      .expect(200);
    const rejected = invalid.data[0];
    await owner
      .patch(`${base()}/imports/${batch.id}/rows/${rejected?.id ?? ''}`)
      .send({ decision: 'IMPORT' })
      .expect(400);

    const committed = (await owner.post(`${base()}/imports/${batch.id}/commit`).expect(200))
      .body as ImportBatchDto;
    expect(committed).toMatchObject({ status: 'COMPLETED', summary: { imported: 4 } });
    await owner.post(`${base()}/imports/${batch.id}/commit`).expect(409);

    const imported = await prisma.transaction.findMany({
      where: { importBatchId: batch.id },
      orderBy: { date: 'asc' },
      include: { category: true },
    });
    expect(
      imported.map((t) => [
        t.description,
        t.amount.toFixed(2),
        t.direction,
        t.type,
        t.status,
        t.source,
        t.category?.name ?? null,
      ]),
    ).toEqual([
      ['Loyer mars', '8000.00', 'OUT', 'EXPENSE', 'DRAFT', 'IMPORT', 'Loyer'],
      ['Vente comptoir', '1250.50', 'IN', 'INCOME', 'DRAFT', 'IMPORT', 'Ventes de marchandises'],
      ['Vente comptoir', '1250.50', 'IN', 'INCOME', 'DRAFT', 'IMPORT', 'Ventes de marchandises'],
      ['Frais bancaires', '45.00', 'OUT', 'EXPENSE', 'DRAFT', 'IMPORT', null],
    ]);
    // Brouillons : le solde ne bouge pas (10 000 − 1 200 de la saisie manuelle).
    expect(await balance()).toBe('8800.00');

    const list = (await owner.get(`${base()}/transactions?importBatchId=${batch.id}`).expect(200))
      .body as { meta: { total: number } };
    expect(list.meta.total).toBe(4);
    expect(
      await owner
        .post(`${base()}/imports/${batch.id}/validate`)
        .expect(200)
        .then((r) => r.body as unknown),
    ).toEqual({ validated: 4 });
    expect(await balance()).toBe('3256.00');
    const history = await prisma.auditLog.count({
      where: {
        organizationId: orgId,
        action: { in: ['transaction.created', 'transaction.validated'] },
        entityId: { in: imported.map((t) => t.id) },
      },
    });
    expect(history).toBe(8);

    // Rapport ligne par ligne.
    const report = await owner.get(`${base()}/imports/${batch.id}/report?format=csv`).expect(200);
    expect(report.headers['content-type']).toContain('text/csv');
    const lines = (report.text || Buffer.from(report.body as Buffer).toString('utf8')).split(
      '\r\n',
    );
    expect(lines[0]).toContain('Ligne;Résultat');
    expect(lines.filter((l) => l.includes('Rejetée'))).toHaveLength(2);
    expect(lines.filter((l) => l.includes('Écartée (doublon)'))).toHaveLength(1);
    expect(lines.filter((l) => l.includes('Importée'))).toHaveLength(4);
  });

  it('importe un classeur XLSX en mode débit / crédit', async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Relevé');
    sheet.addRow(['Date', 'Libellé', 'Débit', 'Crédit']);
    sheet.addRow([new Date(Date.UTC(2026, 3, 2)), 'Achat fournitures', 320.4, null]);
    sheet.addRow([new Date(Date.UTC(2026, 3, 3)), 'Encaissement client', null, 5000]);
    const batch = await upload(Buffer.from(await workbook.xlsx.writeBuffer()), 'releve.xlsx');
    expect(batch.format).toBe('XLSX');
    expect(batch.suggestion.amountMode).toBe('debitCredit');
    const previewed = await map(
      batch.id,
      mapping({ columns: batch.suggestion.columns, amountMode: 'debitCredit' }),
    );
    expect(previewed.summary).toMatchObject({ valid: 2, invalid: 0, toImport: 2 });
    const data = await rows(batch.id);
    expect(
      data.data.map((r) => [r.normalized?.date, r.normalized?.amount, r.normalized?.direction]),
    ).toEqual([
      ['2026-04-02', '320.4000', 'OUT'],
      ['2026-04-03', '5000.0000', 'IN'],
    ]);
  });

  it('refuse les fichiers vides, trop longs ou trop lourds, et une association incohérente', async () => {
    expect((await upload(Buffer.from('\r\n'), 'vide.csv', 400)).code).toBe('FILE_EMPTY');
    const tooMany = [
      'Date;Libellé;Montant',
      ...Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => `01/03/2026;L${String(i)};1`),
    ].join('\n');
    expect((await upload(Buffer.from(tooMany), 'long.csv', 400)).code).toBe('FILE_TOO_MANY_ROWS');
    await owner
      .post(`${base()}/imports`)
      .attach('file', Buffer.alloc(6 * 1024 * 1024, 'a'), 'lourd.csv')
      .expect(413);
    const batch = await upload(latin1(STATEMENT), 'releve.csv');
    await map(batch.id, mapping({ columns: { date: 0, description: 9, amount: 2 } }), 400);
    await map(
      batch.id,
      mapping({ amountMode: 'signed', columns: { date: 0, description: 1 } }),
      400,
    );
    await owner.post(`${base()}/imports/${batch.id}/commit`).expect(409);
  });

  it('abandonne un import non confirmé et supprime ses lignes', async () => {
    const batch = await upload(latin1(STATEMENT), 'releve.csv');
    await owner.delete(`${base()}/imports/${batch.id}`).expect(204);
    await owner.get(`${base()}/imports/${batch.id}`).expect(404);
    expect(await prisma.importRow.count({ where: { batchId: batch.id } })).toBe(0);
  });

  it('isolation et permissions : un lecteur n’importe pas, une autre organisation ne voit rien', async () => {
    const batch = await upload(latin1(STATEMENT), 'releve.csv');
    const { client: other } = await signUp(app, 'other@souss.test');
    const otherOrg = await createOrganization(other, 'Souss SARL');
    await other.get(`/api/v1/orgs/${otherOrg}/imports/${batch.id}`).expect(404);
    await other.get(`/api/v1/orgs/${otherOrg}/imports/${batch.id}/rows`).expect(404);

    await owner
      .post(`${base()}/invitations`)
      .send({ email: 'viewer@atlas.test', role: 'VIEWER' })
      .expect(201);
    const { token } = await lastMail(app, 'viewer@atlas.test', 'invitation');
    const { client: viewer } = await signUp(app, 'viewer@atlas.test', { verify: false });
    await viewer.post('/api/v1/invitations/accept').send({ token }).expect(200);
    await viewer
      .post(`${base()}/imports`)
      .attach('file', latin1(STATEMENT), 'releve.csv')
      .expect(403);
    await viewer.get(`${base()}/imports/template`).expect(403);
  });

  it('fournit un fichier modèle reconnu automatiquement', async () => {
    const template = await owner.get(`${base()}/imports/template?format=csv&locale=fr`).expect(200);
    expect(template.headers['content-disposition']).toContain('financepilot-modele-import.csv');
    const batch = await upload(Buffer.from(template.text), 'modele.csv');
    const previewed = await map(batch.id, mapping({ ...batch.suggestion, accountId: bank }));
    expect(previewed.summary).toMatchObject({ valid: 2, invalid: 0 });
  });
});
