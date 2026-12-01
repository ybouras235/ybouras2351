import { readFile } from 'node:fs/promises';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { signUpViaApi } from './support/helpers';

const csrf = { 'x-fp-csrf': '1' };
const plain = (value: string | null) => (value ?? '').replace(/\s/g, ' ');

const STATEMENT = [
  'Date;Libellé;Montant;Catégorie',
  '05/03/2026;[DEMO] Loyer mars;-8 000,00;Loyer',
  '06/03/2026;[DEMO] Vente comptoir;1 250,50;Ventes de marchandises',
  '31/02/2026;[DEMO] Date impossible;100,00;',
  '06/03/2026;[DEMO] Vente comptoir;1 250,50;Ventes de marchandises',
].join('\n');

async function setup(page: Page): Promise<string> {
  const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas Distribution' });
  const id = orgId ?? '';
  await page.request.post(`/api/v1/orgs/${id}/accounts`, {
    headers: csrf,
    data: {
      name: 'Banque',
      type: 'BANK',
      currency: 'MAD',
      openingBalance: '20000',
      openingBalanceDate: '2026-01-01',
    },
  });
  return id;
}

test('import d’un relevé : fichier, colonnes, vérification, doublons, rapport et validation', async ({
  page,
}) => {
  const orgId = await setup(page);
  await page.goto(`/fr/o/${orgId}/transactions`);
  await page.waitForLoadState('networkidle');
  await page.getByRole('link', { name: 'Importer', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Importer des transactions' })).toBeVisible();
  await page.waitForLoadState('networkidle');

  // 1. Fichier.
  await page.getByLabel(/Cliquez pour choisir un fichier/).setInputFiles({
    name: 'releve.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(STATEMENT, 'utf8'),
  });
  await page.getByRole('button', { name: 'Lire le fichier' }).click();

  // 2-3. Colonnes proposées automatiquement.
  await expect(page.getByRole('heading', { name: 'Associer les colonnes' })).toBeVisible();
  await expect(page.getByLabel('Montant *')).toHaveValue('2');
  await expect(page.getByLabel('Format des dates')).toHaveValue('DD/MM/YYYY');
  await page.getByRole('button', { name: 'Vérifier les lignes' }).click();

  // 4-6. Vérification : 1 erreur, 1 doublon écarté.
  await expect(page.getByRole('heading', { name: 'Vérifier avant d’importer' })).toBeVisible();
  await expect(page.getByTestId('summary-toImport')).toContainText('2');
  await expect(page.getByTestId('summary-invalid')).toContainText('1');
  await expect(page.getByTestId('summary-duplicates')).toContainText('1');
  await expect(page.getByTestId('import-row-4')).toContainText('Date invalide');
  await expect(page.getByTestId('import-row-5')).toContainText('Identique à la ligne 3');

  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);

  // 7. Confirmation.
  await page.getByRole('button', { name: 'Importer 2 transactions' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Importer', exact: true }).click();

  // 8. Rapport, téléchargement et validation du lot.
  await expect(page.getByRole('heading', { name: 'Import terminé' })).toBeVisible();
  await expect(page.getByTestId('report-imported')).toContainText('2');
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Rapport CSV' }).click();
  const report = await readFile(await (await download).path(), 'utf8');
  expect(report).toContain('Rejetée');

  await page.getByRole('button', { name: 'Valider les 2 transactions' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Valider', exact: true }).click();
  await expect(page.getByText('2 transactions validées.')).toBeVisible();

  await page.getByRole('link', { name: 'Voir les transactions importées' }).click();
  await expect(page.getByTestId('import-filter')).toBeVisible();
  await expect(page.getByTestId('transaction-[DEMO] Loyer mars')).toContainText('Validée');
  await page.goto(`/fr/o/${orgId}/treasury`);
  await page.waitForLoadState('networkidle');
  expect(plain(await page.getByTestId('treasury-total').textContent())).toBe('13 250,50 MAD');
});

test('export des transactions filtrées en CSV', async ({ page }) => {
  const orgId = await setup(page);
  const accounts = (await (await page.request.get(`/api/v1/orgs/${orgId}/accounts`)).json()) as {
    id: string;
  }[];
  await page.request.post(`/api/v1/orgs/${orgId}/transactions`, {
    headers: csrf,
    data: {
      type: 'EXPENSE',
      accountId: accounts[0]?.id,
      date: '2026-03-05',
      description: '[DEMO] Loyer',
      amount: '8000',
      validate: true,
    },
  });
  await page.goto(`/fr/o/${orgId}/transactions?type=EXPENSE`);
  await page.waitForLoadState('networkidle');
  const download = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Exporter en CSV' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toMatch(/^financepilot-transactions-\d{4}-\d{2}-\d{2}\.csv$/);
  const content = await readFile(await file.path(), 'utf8');
  expect(content).toContain('2026-03-05;[DEMO] Loyer;Dépense;Validée;-8000.00;MAD;Banque');
});
