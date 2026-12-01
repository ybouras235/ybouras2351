import { type INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createOrganization, createTestApp, resetState, signUp } from './helpers/create-test-app';
import { testEnv } from './test-env';
import { todayIn } from '../src/common/dates/business-date';
import { computeDedupHash } from '../src/modules/transactions/domain/dedup-hash';
import { PrismaService } from '../src/infra/prisma/prisma.service';

type Client = Awaited<ReturnType<typeof signUp>>['client'];

const TRANSACTIONS = 20_000;
const DOCUMENTS = 2_000;
/** Budget de temps par requête (ms), sur une machine de développement. */
const BUDGET_MS = 2_000;

/**
 * Volume réaliste d'une PME sur deux ans : 20 000 transactions validées, 2 000 factures (moitié
 * réglées), 3 comptes. Mesure les écrans et calculs les plus lourds ; échoue au-delà du budget.
 * Lancer avec `pnpm --filter @financepilot/api test:perf`.
 */
describe('Performance sur volume réaliste', () => {
  let app: INestApplication;
  let owner: Client;
  let orgId: string;
  const timings: [string, number][] = [];
  const today = todayIn('Africa/Casablanca');
  const day = (offset: number) => {
    const d = new Date(`${today}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - offset);
    return d;
  };

  beforeAll(async () => {
    app = await createTestApp(testEnv());
    const prisma = app.get(PrismaService);
    await resetState(app);
    ({ client: owner } = await signUp(app, 'perf@atlas.test'));
    orgId = await createOrganization(owner, '[DEMO] Volume');
    const accounts = await Promise.all(
      ['Banque A', 'Banque B', 'Caisse'].map(async (name) =>
        prisma.financialAccount.create({
          data: {
            organizationId: orgId,
            name,
            type: 'BANK',
            currency: 'MAD',
            openingBalance: '100000',
            openingBalanceDate: day(800),
          },
        }),
      ),
    );
    const categories = await prisma.category.findMany({ where: { organizationId: orgId } });
    const income = categories.filter((c) => c.kind === 'INCOME');
    const expense = categories.filter((c) => c.kind === 'EXPENSE');
    const customer = await prisma.counterparty.create({
      data: { organizationId: orgId, kind: 'CUSTOMER', name: '[DEMO] Client' },
    });

    const rows = Array.from({ length: TRANSACTIONS }, (_, i) => {
      const account = accounts[i % 3];
      const isIncome = i % 3 === 0;
      const category = isIncome ? income[i % income.length] : expense[i % expense.length];
      const date = day(i % 730);
      const amount = `${String(100 + (i % 5000))}.50`;
      const description = `[DEMO] Mouvement ${String(i)}`;
      return {
        organizationId: orgId,
        accountId: account?.id ?? '',
        date,
        description,
        amount,
        direction: isIncome ? ('IN' as const) : ('OUT' as const),
        currency: 'MAD',
        type: isIncome ? ('INCOME' as const) : ('EXPENSE' as const),
        categoryId: category?.id ?? null,
        status: 'VALIDATED' as const,
        validatedAt: new Date(),
        dedupHash: computeDedupHash({
          accountId: account?.id ?? '',
          date: date.toISOString().slice(0, 10),
          amount,
          direction: isIncome ? 'IN' : 'OUT',
          description,
          externalRef: null,
        }),
      };
    });
    for (let i = 0; i < rows.length; i += 5000)
      await prisma.transaction.createMany({ data: rows.slice(i, i + 5000) });
    await prisma.document.createMany({
      data: Array.from({ length: DOCUMENTS }, (_, i) => ({
        organizationId: orgId,
        kind: i % 2 === 0 ? ('INVOICE' as const) : ('BILL' as const),
        counterpartyId: i % 2 === 0 ? customer.id : null,
        reference: `[DEMO]-${String(i)}`,
        issueDate: day(i % 700),
        dueDate: day((i % 700) - 30),
        currency: 'MAD',
        subtotal: '1000.0000',
        taxRate: '20.00',
        taxAmount: '200.0000',
        total: '1200.0000',
        paidAmount: i % 4 === 0 ? '1200.0000' : '0.0000',
        lifecycle: 'ISSUED' as const,
        issuedAt: new Date(),
      })),
    });
  });

  afterAll(async () => {
    // eslint-disable-next-line no-console -- tableau des mesures, objet même de ce test
    console.table(timings.map(([route, ms]) => ({ route, ms })));
    await app.close();
  });

  it.each([
    ['liste des transactions (page 1)', '/transactions?page=1&pageSize=25'],
    ['recherche dans les transactions', '/transactions?q=mouvement%201999'],
    ['liste des factures avec totaux', '/documents?kind=INVOICE'],
    ['trésorerie', '/accounts/summary'],
    ['tableau de bord : mois', '/dashboard?period=month'],
    ['tableau de bord : année', '/dashboard?period=year'],
    ['balance âgée', '/aged-balance?kind=INVOICE'],
    ['prévision à 90 jours', '/cash-forecast?horizon=90'],
    ['rapport : résultat estimé de l’année', '/reports/profitAndLoss?period=year'],
    ['clients avec statistiques', '/counterparties?kind=CUSTOMER'],
  ])('%s', async (label, path) => {
    await owner.get(`/api/v1/orgs/${orgId}${path}`).expect(200); // préchauffage
    const start = performance.now();
    await owner.get(`/api/v1/orgs/${orgId}${path}`).expect(200);
    const elapsed = Math.round(performance.now() - start);
    timings.push([label, elapsed]);
    expect(elapsed).toBeLessThan(BUDGET_MS);
  });
});
