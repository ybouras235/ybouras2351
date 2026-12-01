import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { mailLink, signUpViaApi, uniqueEmail } from './support/helpers';

const csrf = { 'x-fp-csrf': '1' };
const plain = (value: string | null) => (value ?? '').replace(/[\u00A0\u202F]/g, ' ');

async function ownerWithOrg(page: Page): Promise<string> {
  const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas Distribution' });
  return orgId ?? '';
}

test('trésorerie : comptes, devise sans taux exclue du total, puis convertie après saisie du taux', async ({
  page,
}) => {
  const orgId = await ownerWithOrg(page);
  await page.goto(`/fr/o/${orgId}/treasury`);
  await page.waitForLoadState('networkidle');
  await expect(page.getByTestId('treasury-total')).toHaveText('Aucun compte actif');

  // Création au clavier, montant saisi au format français.
  await page.getByRole('button', { name: 'Nouveau compte' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Nouveau compte financier' });
  await dialog.getByLabel('Nom').fill('Banque principale');
  await dialog.getByLabel('Banque ou établissement').fill('[DEMO] Banque Atlas');
  await dialog.getByLabel('Solde initial', { exact: true }).fill('25 000,5x');
  await dialog.getByRole('button', { name: 'Créer le compte' }).click();
  await expect(dialog.getByText('Montant invalide (au plus 4 décimales).')).toBeVisible();
  await dialog.getByLabel('Solde initial', { exact: true }).fill('25 000,50');
  await dialog.getByRole('button', { name: 'Créer le compte' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('account-Banque principale')).toContainText('25 000,50 MAD');
  await expect
    .poll(async () => plain(await page.getByTestId('treasury-total').textContent()))
    .toBe('25 000,50 MAD');

  await page.getByRole('button', { name: 'Nouveau compte' }).click();
  await dialog.getByLabel('Nom').fill('Compte EUR');
  await dialog.getByLabel('Devise').selectOption('EUR');
  await dialog.getByLabel('Solde initial', { exact: true }).fill('1000');
  await dialog.getByRole('button', { name: 'Créer le compte' }).click();
  await expect(page.getByTestId('account-Compte EUR')).toBeVisible();

  // Sans taux : l'euro n'est pas additionné, et c'est signalé.
  await expect(
    page.getByText('Total incomplet : aucun taux de change pour EUR.', { exact: false }),
  ).toBeVisible();
  expect(plain(await page.getByTestId('treasury-total').textContent())).toBe('25 000,50 MAD');

  await page.getByRole('link', { name: 'Saisir un taux' }).click();
  await expect(page).toHaveURL(new RegExp(`/fr/o/${orgId}/settings/currencies$`));
  await page.getByLabel('1 EUR = ? MAD').fill('10,85');
  await page.getByRole('button', { name: 'Enregistrer le taux' }).click();
  await expect(page.getByText('Taux enregistré.')).toBeVisible();
  await expect(page.getByText('1 EUR = 10,85 MAD')).toBeVisible();

  await page.goto(`/fr/o/${orgId}/treasury`);

  await page.waitForLoadState('networkidle');
  await expect
    .poll(async () => plain(await page.getByTestId('treasury-total').textContent()))
    .toBe('35 850,50 MAD');
  await expect(page.getByText(/Total incomplet/)).toHaveCount(0);
  await expect(page.getByTestId('treasury-EUR')).toContainText('1 EUR = 10,85 MAD');
});

test('la devise de base est figée dès qu’un compte existe', async ({ page }) => {
  const orgId = await ownerWithOrg(page);
  await page.goto(`/fr/o/${orgId}/settings`);
  await page.waitForLoadState('networkidle');
  await expect(page.getByLabel('Devise de base')).toBeEnabled();

  await page.request.post(`/api/v1/orgs/${orgId}/accounts`, {
    headers: csrf,
    data: {
      name: 'Caisse',
      type: 'CASH',
      currency: 'MAD',
      openingBalance: '0',
      openingBalanceDate: '2026-01-01',
    },
  });
  await page.reload();
  await page.waitForLoadState('networkidle');
  await expect(page.getByLabel('Devise de base')).toBeDisabled();
  await expect(
    page.getByText('Figée : des comptes ou des taux de change existent déjà.'),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Devises' }).click();
  await expect(page.getByTestId('base-currency')).toHaveText('MAD');
});

test('catégories : sous-catégorie, archivage du parent, suppression confirmée', async ({
  page,
}) => {
  const orgId = await ownerWithOrg(page);
  await page.goto(`/fr/o/${orgId}/settings/categories`);
  await page.waitForLoadState('networkidle');
  await expect(page.getByTestId('category-Achats de marchandises')).toContainText('Coût direct');

  const expenses = page.getByRole('region', { name: 'Dépenses' });
  await expenses.getByRole('button', { name: 'Ajouter' }).click();
  const dialog = page.getByRole('dialog', { name: 'Nouvelle catégorie de dépenses' });
  await dialog.getByLabel('Nom').fill('Loyer entrepôt');
  await dialog.getByLabel('Catégorie parente').selectOption({ label: 'Loyer' });
  await dialog.getByRole('button', { name: 'Créer' }).click();
  await expect(page.getByText('Catégorie enregistrée.')).toBeVisible();
  const child = page.getByTestId('category-Loyer entrepôt');
  await expect(child).toContainText('Charge d’exploitation');

  // Archiver le parent archive aussi la sous-catégorie : elles disparaissent de la liste.
  await page.getByRole('button', { name: 'Archiver Loyer', exact: true }).click();
  await expect(page.getByText('Catégorie archivée.')).toBeVisible();
  await expect(child).toHaveCount(0);
  await page.getByLabel('Afficher les catégories archivées').check();
  await expect(child).toContainText('Archivée');

  await page.getByRole('button', { name: 'Restaurer Loyer', exact: true }).click();
  await page.getByRole('button', { name: 'Restaurer Loyer entrepôt' }).click();
  await child.getByRole('button', { name: 'Supprimer' }).click();
  const confirm = page.getByRole('dialog', { name: 'Supprimer cette catégorie ?' });
  await confirm.getByRole('button', { name: 'Supprimer' }).click();
  await expect(page.getByText('Catégorie supprimée.')).toBeVisible();
  await expect(child).toHaveCount(0);
  // Les catégories par défaut ne proposent pas de suppression.
  await expect(
    page.getByTestId('category-Loyer').getByRole('button', { name: 'Supprimer' }),
  ).toHaveCount(0);
});

test('un Lecteur consulte la trésorerie et les catégories sans pouvoir les modifier', async ({
  page,
  browser,
}) => {
  const orgId = await ownerWithOrg(page);
  await page.request.post(`/api/v1/orgs/${orgId}/accounts`, {
    headers: csrf,
    data: {
      name: 'Banque',
      type: 'BANK',
      currency: 'MAD',
      openingBalance: '1000',
      openingBalanceDate: '2026-01-01',
    },
  });
  const viewerEmail = uniqueEmail('lecteur');
  await page.request.post(`/api/v1/orgs/${orgId}/invitations`, {
    headers: csrf,
    data: { email: viewerEmail, role: 'VIEWER' },
  });
  const token = decodeURIComponent(
    new URL(await mailLink(viewerEmail, 'invitation')).hash.replace('#token=', ''),
  );

  const viewer = await browser.newContext({
    baseURL: test.info().project.use.baseURL ?? '',
    locale: 'fr-FR',
  });
  await signUpViaApi(viewer.request, { email: viewerEmail });
  await viewer.request.post('/api/v1/invitations/accept', { headers: csrf, data: { token } });
  const viewerPage = await viewer.newPage();

  await viewerPage.goto(`/fr/o/${orgId}/treasury`);

  await viewerPage.waitForLoadState('networkidle');
  await expect(viewerPage.getByTestId('account-Banque')).toBeVisible();
  await expect(viewerPage.getByRole('button', { name: 'Nouveau compte' })).toHaveCount(0);
  await viewerPage.goto(`/fr/o/${orgId}/settings/categories`);
  await viewerPage.waitForLoadState('networkidle');
  await expect(viewerPage.getByTestId('category-Loyer')).toBeVisible();
  await expect(viewerPage.getByRole('button', { name: 'Ajouter' })).toHaveCount(0);
  await viewerPage.goto(`/fr/o/${orgId}/settings/currencies`);
  await viewerPage.waitForLoadState('networkidle');
  await expect(viewerPage.getByRole('button', { name: 'Enregistrer le taux' })).toHaveCount(0);
  await viewer.close();
});

for (const path of ['treasury', 'settings/categories', 'settings/currencies']) {
  test(`aucune violation d’accessibilité WCAG 2.1 AA sur ${path}`, async ({ page }) => {
    const orgId = await ownerWithOrg(page);
    await page.request.post(`/api/v1/orgs/${orgId}/accounts`, {
      headers: csrf,
      data: {
        name: 'Compte USD',
        type: 'BANK',
        currency: 'USD',
        openingBalance: '10',
        openingBalanceDate: '2026-01-01',
      },
    });
    await page.goto(`/fr/o/${orgId}/${path}`);
    await page.waitForLoadState('networkidle');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });
}
