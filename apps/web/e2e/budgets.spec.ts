import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { signUpViaApi } from './support/helpers';

const csrf = { 'x-fp-csrf': '1' };
const plain = (value: string | null) => (value ?? '').replace(/\s/g, ' ');
const today = new Date().toISOString().slice(0, 10);
const shift = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

async function setup(page: Page) {
  const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas Distribution' });
  const id = orgId ?? '';
  const post = async (path: string, data: Record<string, unknown>) =>
    (await (
      await page.request.post(`/api/v1/orgs/${id}${path}`, { headers: csrf, data })
    ).json()) as { id: string };
  const bank = (
    await post('/accounts', {
      name: 'Banque',
      type: 'BANK',
      currency: 'MAD',
      openingBalance: '0',
      openingBalanceDate: '2025-01-01',
    })
  ).id;
  const categories = (await (await page.request.get(`/api/v1/orgs/${id}/categories`)).json()) as {
    id: string;
    name: string;
  }[];
  const category = (name: string) => categories.find((c) => c.name === name)?.id;
  return { id, post, bank, category };
}

test('budget : création, saisie, activation, comparaison au réel et alerte au tableau de bord', async ({
  page,
}) => {
  const { id, post, bank, category } = await setup(page);
  await post('/transactions', {
    type: 'EXPENSE',
    accountId: bank,
    date: today,
    description: '[DEMO] Loyer',
    amount: '9500',
    categoryId: category('Loyer'),
    validate: true,
  });

  await page.goto(`/fr/o/${id}/budgets`);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Nouveau budget' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nouveau budget' });
  await dialog.getByLabel('Nom', { exact: true }).fill('[DEMO] Budget 12 mois');
  await dialog.getByLabel('Premier mois').fill(today.slice(0, 7));
  await dialog.getByRole('button', { name: 'Créer le budget' }).click();

  await expect(page.getByTestId('budget-name')).toHaveText('[DEMO] Budget 12 mois');
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Ajouter une catégorie').selectOption({ label: 'Loyer' });
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
  const row = page.getByTestId('editor-Loyer');
  await row.getByRole('textbox').first().fill('10 000');
  await row.getByRole('button', { name: 'Recopier' }).click();
  await expect(row.getByRole('textbox').last()).toHaveValue('10 000');
  await page.getByRole('button', { name: 'Enregistrer les montants' }).click();

  await page.getByRole('button', { name: 'Activer' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Activer' }).click();
  await expect(page.getByText('Actif', { exact: true })).toBeVisible();

  // Période en cours : 9 500 / 10 000 = 95 %, au-delà du seuil de 90 %.
  const line = page.getByTestId('line-Loyer');
  await expect(line).toContainText('Seuil atteint');
  expect(plain(await line.textContent())).toContain('9 500,00 MAD');
  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);

  await page.getByLabel('Période').selectOption('all');
  await expect(line).toContainText('Dans le budget');

  await page.goto(`/fr/o/${id}/dashboard`);
  await page.waitForLoadState('networkidle');
  await expect(page.getByTestId('budget-alert')).toContainText('Loyer');
});

test('créances : balance âgée par tranche et par client', async ({ page }) => {
  const { id, post } = await setup(page);
  const customer = (
    await post('/counterparties', { kind: 'CUSTOMER', name: '[DEMO] Client Atlas' })
  ).id;
  for (const [reference, due, subtotal] of [
    ['A', shift(10), '1000'],
    ['B', shift(-15), '2000'],
    ['C', shift(-95), '500'],
  ] as const) {
    const doc = await post('/documents', {
      kind: 'INVOICE',
      counterpartyId: customer,
      reference,
      issueDate: shift(-120),
      dueDate: due,
      currency: 'MAD',
      subtotal,
      taxRate: '20',
    });
    await page.request.post(`/api/v1/orgs/${id}/documents/${doc.id}/issue`, { headers: csrf });
  }
  await page.goto(`/fr/o/${id}/receivables`);
  await page.waitForLoadState('networkidle');
  expect(plain(await page.getByTestId('aged-total').textContent())).toBe('4 200,00 MAD');
  await expect(page.getByTestId('bucket-notDue')).toContainText('1 200,00 MAD');
  await expect(page.getByTestId('bucket-d1to30')).toContainText('2 400,00 MAD');
  await expect(page.getByTestId('bucket-over90')).toContainText('600,00 MAD');
  await expect(page.getByTestId('aged-doc-C')).toContainText('95 jours de retard');
  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);

  await page.goto(`/fr/o/${id}/payables`);
  await page.waitForLoadState('networkidle');
  await expect(page.getByText('Aucune dette')).toBeVisible();
});
