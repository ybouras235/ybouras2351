import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { signUpViaApi } from './support/helpers';

const csrf = { 'x-fp-csrf': '1' };
const plain = (value: string | null) => (value ?? '').replace(/\s/g, ' ');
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
      openingBalance: '20000',
      openingBalanceDate: '2025-01-01',
    })
  ).id;
  await post('/transactions', {
    type: 'EXPENSE',
    accountId: bank,
    date: shift(-15),
    description: '[DEMO] Loyer',
    amount: '9000',
    validate: true,
  });
  const bill = await post('/documents', {
    kind: 'BILL',
    reference: 'FR-1',
    issueDate: shift(-10),
    dueDate: shift(10),
    currency: 'MAD',
    subtotal: '10000',
    taxRate: '20',
  });
  await page.request.post(`/api/v1/orgs/${id}/documents/${bill.id}/issue`, { headers: csrf });
  return id;
}

test('prévision de trésorerie : scénarios, échéances connues et alerte de solde faible', async ({
  page,
}) => {
  const id = await setup(page);
  await page.goto(`/fr/o/${id}/treasury`);
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Horizon').selectOption('30');
  // Solde 11 000 ; facture fournisseur 12 000 à J+10 ; estimations : 9 000 ÷ 90 = 100 / jour de sorties.
  await expect(page.getByTestId('scenario-central-end')).toHaveText(/−?-?4\s000,00\sMAD/);
  await expect(page.getByTestId('low-balance-alert')).toContainText('Scénario Central');
  await page.getByText(/1 échéance connue/).click();
  await expect(page.getByText('Facture fournisseur')).toBeVisible();
  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});

test('rapports : aperçu avec période, devise et date, puis PDF et Excel', async ({ page }) => {
  const id = await setup(page);
  await page.goto(`/fr/o/${id}/reports?type=payables`);
  await page.waitForLoadState('networkidle');
  const preview = page.getByTestId('report-preview');
  await expect(preview.getByRole('heading', { name: 'Dettes fournisseurs' })).toBeVisible();
  await expect(page.getByTestId('report-meta')).toContainText('MAD');
  await expect(page.getByTestId('report-meta')).toContainText(/^au /);
  expect(plain(await preview.textContent())).toContain('12 000,00 MAD');

  const pdf = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Télécharger en PDF' }).click();
  const pdfFile = await pdf;
  expect(pdfFile.suggestedFilename()).toMatch(/^financepilot-dettes-fournisseurs-.+\.pdf$/);
  expect((await readFile(await pdfFile.path())).subarray(0, 5).toString()).toBe('%PDF-');

  await page.getByRole('button', { name: 'Résultat estimé' }).click();
  await expect(page).toHaveURL(/type=profitAndLoss/);
  await expect(preview.getByRole('heading', { name: 'Résultat estimé' })).toBeVisible();
  const xlsx = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Télécharger en Excel' }).click();
  expect((await xlsx).suggestedFilename()).toMatch(/\.xlsx$/);

  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});
