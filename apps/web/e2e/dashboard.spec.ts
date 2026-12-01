import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { signUpViaApi } from './support/helpers';

const csrf = { 'x-fp-csrf': '1' };
const plain = (value: string | null) => (value ?? '').replace(/\s/g, ' ');

/** Mars 2026 : facture HT 10 000 encaissée (12 000 TTC), loyer 3 000, vente comptoir 1 500. */
async function seed(page: Page): Promise<string> {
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
      openingBalance: '20000',
      openingBalanceDate: '2026-01-01',
    })
  ).id;
  const invoice = await post('/documents', {
    kind: 'INVOICE',
    reference: 'F-1',
    issueDate: '2026-03-03',
    dueDate: '2026-04-03',
    currency: 'MAD',
    subtotal: '10000',
    taxRate: '20',
  });
  await page.request.post(`/api/v1/orgs/${id}/documents/${invoice.id}/issue`, { headers: csrf });
  await post(`/documents/${invoice.id}/payments`, {
    accountId: bank,
    date: '2026-03-20',
    amount: '12000',
    validate: true,
  });
  const tx = (data: Record<string, unknown>) =>
    post('/transactions', { accountId: bank, validate: true, ...data });
  await tx({ type: 'EXPENSE', date: '2026-03-05', description: '[DEMO] Loyer', amount: '3000' });
  await tx({ type: 'INCOME', date: '2026-03-12', description: '[DEMO] Comptoir', amount: '1500' });
  return id;
}

test('indicateurs de la période, sans double comptage, avec données insuffisantes explicites', async ({
  page,
}) => {
  const orgId = await seed(page);
  await page.goto(`/fr/o/${orgId}/dashboard?period=custom&from=2026-03-01&to=2026-03-31`);
  await page.waitForLoadState('networkidle');

  const value = async (key: string) =>
    plain(await page.getByTestId(`kpi-${key}-value`).textContent());
  // CA = 10 000 HT + 1 500 : l'encaissement de 12 000 n'est pas recompté.
  expect(await value('revenue')).toBe('11 500,00 MAD');
  expect(await value('expenses')).toBe('3 000,00 MAD');
  expect(await value('netProfit')).toBe('8 500,00 MAD');
  expect(await value('cashIn')).toBe('13 500,00 MAD');
  expect(await value('cashAvailable')).toBe('30 500,00 MAD');
  // Aucun coût des ventes : le résultat brut n'est pas affiché à zéro.
  await expect(page.getByTestId('kpi-grossProfit')).toContainText('Données insuffisantes');

  // La définition de chaque indicateur est consultable.
  const card = page.getByTestId('kpi-revenue');
  await card.getByText('Définition').click();
  await expect(card).toContainText('ne sont pas recomptés');

  // Infobulle du graphique au survol.
  const chart = page.getByRole('img', { name: /Graphique en colonnes/ });
  await chart.hover({ position: { x: 120, y: 120 } });
  await expect(page.getByRole('status').filter({ hasText: 'Chiffre d’affaires' })).toBeVisible();

  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});

test('le filtre de période est porté par l’URL', async ({ page }) => {
  const orgId = await seed(page);
  await page.goto(`/fr/o/${orgId}/dashboard`);
  await page.waitForLoadState('networkidle');
  await expect(page.getByTestId('dashboard-period')).toContainText('comparée à');

  await page.getByLabel('Période', { exact: true }).selectOption('year');
  await expect(page).toHaveURL(/period=year/);
  await expect(page.getByTestId('dashboard-period')).toContainText('1 janv. 2026');

  await page.getByLabel('Comparer à la période précédente').uncheck();
  await expect(page).toHaveURL(/compare=none/);
  await expect(page.getByTestId('dashboard-period')).not.toContainText('comparée à');

  await page.getByLabel('Période', { exact: true }).selectOption('custom');
  await page.getByLabel('Du', { exact: true }).fill('2026-03-01');
  await page.getByLabel('Au', { exact: true }).fill('2026-03-31');
  await page.getByRole('button', { name: 'Appliquer' }).click();
  await expect(page).toHaveURL(/from=2026-03-01&to=2026-03-31/);
  expect(plain(await page.getByTestId('kpi-revenue-value').textContent())).toBe('11 500,00 MAD');
});
