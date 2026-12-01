import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { signUpViaApi } from './support/helpers';

const csrf = { 'x-fp-csrf': '1' };
const plain = (value: string | null) => (value ?? '').replace(/[\u00A0\u202F]/g, ' ');

async function setup(page: Page): Promise<{ orgId: string; bank: string }> {
  const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas Distribution' });
  const id = orgId ?? '';
  const bank = (
    (await (
      await page.request.post(`/api/v1/orgs/${id}/accounts`, {
        headers: csrf,
        data: {
          name: 'Banque',
          type: 'BANK',
          currency: 'MAD',
          openingBalance: '0',
          openingBalanceDate: '2026-01-01',
        },
      })
    ).json()) as { id: string }
  ).id;
  return { orgId: id, bank };
}

test('client, facture HT/TVA/TTC, encaissements partiels et reste dû', async ({ page }) => {
  const { orgId } = await setup(page);

  // 1. Création du client avec un délai de paiement.
  await page.goto(`/fr/o/${orgId}/customers`);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Nouveau client' }).first().click();
  const partyForm = page.getByRole('dialog', { name: 'Nouveau client' });
  await partyForm.getByLabel('Nom', { exact: true }).fill('[DEMO] Client Atlas');
  await partyForm.getByLabel('Délai de paiement (jours)').fill('45');
  await partyForm.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(partyForm).toBeHidden();
  await expect(page.getByTestId('counterparty-[DEMO] Client Atlas')).toContainText(
    'Aucune facture',
  );

  // 2. Facture : l'aperçu TTC suit la saisie HT et le taux.
  await page.goto(`/fr/o/${orgId}/revenues`);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Nouvelle facture' }).click();
  const form = page.getByRole('dialog', { name: 'Nouvelle facture client' });
  await form.getByLabel('Client', { exact: true }).selectOption({ label: '[DEMO] Client Atlas' });
  await form.getByLabel('Numéro de facture').fill('F-2026-042');
  await form.getByLabel('Montant HT').fill('10 000');
  await form.getByLabel('Taux de TVA').selectOption('20');
  await expect(form.getByTestId('document-preview')).toContainText('12 000,00 MAD');
  await form.getByRole('button', { name: 'Enregistrer le brouillon' }).click();

  // 3. Le détail s'ouvre : émission puis encaissement partiel.
  const details = page.getByRole('dialog', { name: 'Détail de la facture' });
  await expect(details.getByTestId('document-total')).toHaveText(/12\s000,00\sMAD/);
  await details.getByRole('button', { name: 'Émettre' }).click();
  await details.getByRole('button', { name: 'Enregistrer un encaissement' }).click();
  await details.getByLabel('Montant (MAD)').fill('4 000');
  await details.getByRole('button', { name: 'Enregistrer le paiement' }).click();
  await expect(details.getByTestId('document-remaining')).toHaveText(/8\s000,00\sMAD/);
  await expect(details.getByText('Partiellement payée')).toBeVisible();
  await expect(details.getByTestId('document-payment')).toHaveCount(1);

  // 4. Second encaissement : soldée.
  await details.getByRole('button', { name: 'Enregistrer un encaissement' }).click();
  await expect(details.getByLabel('Montant (MAD)')).toHaveValue('8000.00');
  await details.getByRole('button', { name: 'Enregistrer le paiement' }).click();
  await expect(details.getByTestId('document-remaining')).toHaveText(/0,00\sMAD/);
  await expect(details.getByText('Payée', { exact: true })).toBeVisible();
  await details.press('Escape');

  const row = page.getByTestId('document-F-2026-042');
  await expect(row).toContainText('Payée');
  expect(plain(await page.getByTestId('document-totals-MAD').textContent())).toContain(
    'Encaissé 12 000,00 MAD',
  );

  // 5. Le client affiche le facturé et un reste dû nul ; la trésorerie a suivi.
  await page.goto(`/fr/o/${orgId}/customers`);
  await page.waitForLoadState('networkidle');
  await expect(page.getByTestId('counterparty-[DEMO] Client Atlas')).toContainText('1 facture');
  await page.goto(`/fr/o/${orgId}/treasury`);
  await page.waitForLoadState('networkidle');
  expect(plain(await page.getByTestId('treasury-total').textContent())).toBe('12 000,00 MAD');

  // 6. Les encaissements apparaissent dans les transactions, rattachés au client.
  await page.goto(`/fr/o/${orgId}/transactions`);
  await page.waitForLoadState('networkidle');
  await page.getByTestId('transaction-Encaissement F-2026-042').first().getByRole('button').click();
  const tx = page.getByRole('dialog', { name: 'Détail de la transaction' });
  await expect(tx.getByText('[DEMO] Client Atlas')).toBeVisible();
  await expect(tx.getByRole('link', { name: 'F-2026-042' })).toBeVisible();
  await expect(tx.getByRole('button', { name: 'Modifier' })).toHaveCount(0);
});

test('facture fournisseur : un paiement en brouillon ne réduit pas le reste dû', async ({
  page,
}) => {
  const { orgId } = await setup(page);
  const supplier = (
    (await (
      await page.request.post(`/api/v1/orgs/${orgId}/counterparties`, {
        headers: csrf,
        data: { kind: 'SUPPLIER', name: '[DEMO] Fournisseur Rif' },
      })
    ).json()) as { id: string }
  ).id;
  const bill = (
    (await (
      await page.request.post(`/api/v1/orgs/${orgId}/documents`, {
        headers: csrf,
        data: {
          kind: 'BILL',
          counterpartyId: supplier,
          reference: 'FR-77',
          issueDate: '2026-01-05',
          dueDate: '2026-02-05',
          currency: 'MAD',
          subtotal: '1000',
          taxRate: '10',
        },
      })
    ).json()) as { id: string }
  ).id;
  await page.request.post(`/api/v1/orgs/${orgId}/documents/${bill}/issue`, { headers: csrf });

  await page.goto(`/fr/o/${orgId}/expenses?status=OVERDUE`);
  await page.waitForLoadState('networkidle');
  const row = page.getByTestId('document-FR-77');
  await expect(row).toContainText('En retard');
  await row.getByRole('button', { name: '[DEMO] Fournisseur Rif' }).click();
  const details = page.getByRole('dialog', { name: 'Détail de la facture' });
  await details.getByRole('button', { name: 'Enregistrer un paiement' }).click();
  await details.getByLabel('Montant (MAD)').fill('500');
  await details.getByLabel(/Valider immédiatement/).uncheck();
  await details.getByRole('button', { name: 'Enregistrer le paiement' }).click();
  await expect(details.getByTestId('document-payment')).toContainText('Brouillon');
  await expect(details.getByTestId('document-remaining')).toHaveText(/1\s100,00\sMAD/);

  const axe = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect(axe.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});

test('pages clients et revenus accessibles (axe)', async ({ page }) => {
  const { orgId } = await setup(page);
  for (const section of ['customers', 'suppliers', 'revenues', 'expenses']) {
    await page.goto(`/fr/o/${orgId}/${section}`);
    await page.waitForLoadState('networkidle');
    const axe = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(axe.violations.map((v) => `${section} ${v.id}: ${v.help}`)).toEqual([]);
  }
});
