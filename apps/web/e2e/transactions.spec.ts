import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { signUpViaApi } from './support/helpers';

const csrf = { 'x-fp-csrf': '1' };
const plain = (value: string | null) => (value ?? '').replace(/[\u00A0\u202F]/g, ' ');

/** Organisation avec deux comptes en MAD ; renvoie les identifiants utiles. */
async function setup(page: Page): Promise<{ orgId: string; bank: string; cash: string }> {
  const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas Distribution' });
  const account = async (name: string, type: string, openingBalance: string) =>
    (
      (await (
        await page.request.post(`/api/v1/orgs/${orgId ?? ''}/accounts`, {
          headers: csrf,
          data: { name, type, currency: 'MAD', openingBalance, openingBalanceDate: '2026-01-01' },
        })
      ).json()) as { id: string }
    ).id;
  return {
    orgId: orgId ?? '',
    bank: await account('Banque', 'BANK', '10000'),
    cash: await account('Caisse', 'CASH', '500'),
  };
}

async function balanceText(page: Page, orgId: string, accountName: string): Promise<string> {
  await page.goto(`/fr/o/${orgId}/treasury`);
  await page.waitForLoadState('networkidle');
  return plain(await page.getByTestId(`account-${accountName}`).locator('td').nth(2).textContent());
}

test('saisie d’une dépense en brouillon, validation, puis annulation avec motif', async ({
  page,
}) => {
  const { orgId } = await setup(page);
  await page.goto(`/fr/o/${orgId}/transactions`);
  await page.waitForLoadState('networkidle');

  await page.getByRole('button', { name: 'Nouvelle transaction' }).click();
  const form = page.getByRole('dialog', { name: 'Nouvelle transaction' });
  await form.getByLabel('Libellé').fill('Loyer décembre');
  await form.getByLabel('Montant', { exact: true }).fill('2 500,00');
  await form.getByLabel('Catégorie').selectOption({ label: 'Loyer' });
  await form.getByRole('button', { name: 'Enregistrer la transaction' }).click();
  await expect(form).toBeHidden();

  const row = page.getByTestId('transaction-Loyer décembre');
  await expect(row).toContainText('Brouillon');
  await expect(row).toContainText('2 500,00 MAD');
  // Un brouillon ne touche pas au solde.
  expect(await balanceText(page, orgId, 'Banque')).toBe('10 000,00 MAD');

  await page.goto(`/fr/o/${orgId}/transactions`);
  await page.waitForLoadState('networkidle');
  await row.getByRole('button', { name: 'Loyer décembre' }).click();
  const details = page.getByRole('dialog', { name: 'Détail de la transaction' });
  await details.getByRole('button', { name: 'Valider', exact: true }).click();
  await expect(details).toBeHidden();
  await expect(row).toContainText('Validée');
  expect(await balanceText(page, orgId, 'Banque')).toBe('7 500,00 MAD');

  await page.goto(`/fr/o/${orgId}/transactions`);
  await page.waitForLoadState('networkidle');
  await row.getByRole('button', { name: 'Loyer décembre' }).click();
  await details.getByRole('button', { name: 'Annuler la transaction…' }).click();
  await details.getByLabel('Motif de l’annulation').fill('Bail résilié');
  await details.getByRole('button', { name: 'Annuler la transaction', exact: true }).click();
  await expect(row).toContainText('Annulée');
  expect(await balanceText(page, orgId, 'Banque')).toBe('10 000,00 MAD');

  // L'historique retrace la saisie, la validation et l'annulation.
  await page.goto(`/fr/o/${orgId}/transactions`);
  await page.waitForLoadState('networkidle');
  await row.getByRole('button', { name: 'Loyer décembre' }).click();
  await expect(details.getByText('Annulée : Bail résilié')).toBeVisible();
  for (const action of ['Transaction saisie', 'Transaction validée', 'Transaction annulée']) {
    await expect(details.getByText(action, { exact: true })).toBeVisible();
  }
});

test('signale un doublon probable et permet de confirmer', async ({ page }) => {
  const { orgId, bank } = await setup(page);
  await page.request.post(`/api/v1/orgs/${orgId}/transactions`, {
    headers: csrf,
    data: {
      type: 'EXPENSE',
      accountId: bank,
      date: '2026-11-10',
      description: 'Électricité',
      amount: '730',
    },
  });
  await page.goto(`/fr/o/${orgId}/transactions`);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Nouvelle transaction' }).click();
  const form = page.getByRole('dialog', { name: 'Nouvelle transaction' });
  await form.getByLabel('Date').fill('2026-11-10');
  await form.getByLabel('Libellé').fill('electricite');
  await form.getByLabel('Montant', { exact: true }).fill('730');
  await form.getByRole('button', { name: 'Enregistrer la transaction' }).click();
  await expect(form.getByText(/Une transaction identique existe déjà/)).toBeVisible();
  await form.getByRole('button', { name: 'Ce n’est pas un doublon : créer quand même' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText('Page 1 sur 1 · 2 transactions')).toBeVisible();
});

test('un transfert crée deux écritures liées et n’entre pas dans les totaux', async ({ page }) => {
  const { orgId } = await setup(page);
  await page.goto(`/fr/o/${orgId}/transactions`);
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: 'Nouveau transfert' }).click();
  const form = page.getByRole('dialog', { name: 'Nouveau transfert' });
  await form.getByLabel('Montant envoyé (MAD)').fill('1 000');
  await form.getByLabel('Valider immédiatement', { exact: false }).check();
  await form.getByRole('button', { name: 'Enregistrer le transfert' }).click();
  await expect(form).toBeHidden();

  const rows = page.getByTestId('transaction-Transfert entre comptes');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Validée');
  // Aucun total : les transferts ne sont ni des entrées ni des sorties de trésorerie.
  await expect(page.getByTestId('totals-MAD')).toHaveCount(0);
  expect(await balanceText(page, orgId, 'Banque')).toBe('9 000,00 MAD');
  expect(await balanceText(page, orgId, 'Caisse')).toBe('1 500,00 MAD');
});

test('recherche et filtres sont portés par l’URL', async ({ page }) => {
  const { orgId, bank, cash } = await setup(page);
  const add = (data: Record<string, unknown>) =>
    page.request.post(`/api/v1/orgs/${orgId}/transactions`, {
      headers: csrf,
      data: { date: '2026-11-10', ...data },
    });
  await add({
    type: 'INCOME',
    accountId: bank,
    description: 'Vente Marjane',
    amount: '5000',
    validate: true,
  });
  await add({ type: 'EXPENSE', accountId: cash, description: 'Taxi', amount: '80' });
  await add({
    type: 'EXPENSE',
    accountId: bank,
    description: 'Assurance',
    amount: '1200',
    validate: true,
  });

  await page.goto(`/fr/o/${orgId}/transactions`);
  await page.waitForLoadState('networkidle');
  await expect
    .poll(async () => plain(await page.getByTestId('totals-MAD').textContent()))
    .toContain('Entrées + 5 000,00 MAD');

  await page.getByRole('searchbox').fill('marjane');
  await expect(page).toHaveURL(/[?&]q=marjane/);
  await expect(page.getByText('Page 1 sur 1 · 1 transactions')).toBeVisible();

  await page.getByRole('button', { name: 'Effacer les filtres' }).click();
  await page.getByLabel('Statut').selectOption('DRAFT');
  await expect(page).toHaveURL(/status=DRAFT/);
  await expect(page.getByTestId('transaction-Taxi')).toBeVisible();
  await expect(page.getByTestId('transaction-Assurance')).toHaveCount(0);

  // L'URL filtrée se recharge à l'identique.
  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(page.getByLabel('Statut')).toHaveValue('DRAFT');
  await expect(page.getByTestId('transaction-Taxi')).toBeVisible();
});

test('aucune violation d’accessibilité WCAG 2.1 AA sur la liste et le détail', async ({ page }) => {
  const { orgId, bank } = await setup(page);
  await page.request.post(`/api/v1/orgs/${orgId}/transactions`, {
    headers: csrf,
    data: {
      type: 'INCOME',
      accountId: bank,
      date: '2026-11-10',
      description: 'Vente',
      amount: '100',
      validate: true,
    },
  });
  await page.goto(`/fr/o/${orgId}/transactions`);
  await page.waitForLoadState('networkidle');
  const axe = () =>
    new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  expect((await axe()).violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  await page.getByTestId('transaction-Vente').getByRole('button', { name: 'Vente' }).click();
  await page
    .getByRole('dialog', { name: 'Détail de la transaction' })
    .getByText('Historique')
    .waitFor();
  expect((await axe()).violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});
