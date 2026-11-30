import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';

const NAV_LABELS_FR = [
  'Tableau de bord',
  'Transactions',
  'Revenus',
  'Dépenses',
  'Clients',
  'Fournisseurs',
  'Créances',
  'Dettes',
  'Budgets',
  'Trésorerie',
  'Rapports',
  'Paramètres',
];

/** Ouvre le tiroir de navigation sur les petits écrans (il est toujours visible sur desktop). */
async function openNavigationIfCollapsed(page: Page) {
  const menuButton = page.getByRole('button', { name: /Ouvrir le menu|Open menu|فتح القائمة/ });
  if (await menuButton.isVisible()) await menuButton.click();
}

test.describe('navigateur configuré en français', () => {
  test.use({ locale: 'fr-FR' });

  test('la racine redirige vers le tableau de bord en français', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/fr\/dashboard$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Tableau de bord' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  });
});

test.describe('navigateur configuré en arabe', () => {
  test.use({ locale: 'ar-MA' });

  test('la racine détecte la langue du navigateur', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/ar\/dashboard$/);
    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  });
});

test('la navigation principale contient les 12 modules et indique la page courante', async ({
  page,
}) => {
  await page.goto('/fr/dashboard');
  await openNavigationIfCollapsed(page);
  const nav = page.getByRole('navigation', { name: 'Navigation principale' });
  for (const label of NAV_LABELS_FR) {
    await expect(nav.getByRole('link', { name: label, exact: true })).toBeVisible();
  }
  await nav.getByRole('link', { name: 'Trésorerie', exact: true }).click();
  await expect(page).toHaveURL(/\/fr\/treasury$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Trésorerie' })).toBeVisible();
  await expect(page.getByText('Ce module sera livré au sprint 8.')).toBeVisible();
  await openNavigationIfCollapsed(page);
  await expect(nav.getByRole('link', { name: 'Trésorerie', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('l’arabe s’affiche de droite à gauche et le changement de langue conserve la page', async ({
  page,
}) => {
  await page.goto('/fr/budgets');
  await page.getByLabel('Langue').selectOption('ar');
  await expect(page).toHaveURL(/\/ar\/budgets$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar');
  await expect(page.getByRole('heading', { level: 1, name: 'الميزانيات' })).toBeVisible();

  await page.getByLabel('اللغة').selectOption('en');
  await expect(page).toHaveURL(/\/en\/budgets$/);
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.getByRole('heading', { level: 1, name: 'Budgets' })).toBeVisible();
});

test('en RTL, la barre latérale est à droite sur desktop', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Disposition desktop uniquement');
  await page.goto('/ar/dashboard');
  const sidebar = await page.locator('#sidebar').boundingBox();
  const main = await page.locator('#main-content').boundingBox();
  expect(sidebar && main && sidebar.x > main.x).toBe(true);
});

test('le premier élément atteint au clavier est le lien d’évitement', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Navigation clavier testée sur desktop');
  await page.goto('/fr/dashboard');
  await page.keyboard.press('Tab');
  const skipLink = page.getByRole('link', { name: 'Aller au contenu principal' });
  await expect(skipLink).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#main-content$/);
});

test('la page d’état affiche l’API et ses dépendances opérationnelles', async ({ page }) => {
  await page.goto('/fr/status');
  await expect(page.getByTestId('status-overall')).toHaveText('Opérationnel');
  await expect(page.getByTestId('status-database')).toContainText('Disponible');
  await expect(page.getByTestId('status-redis')).toContainText('Disponible');
  await page.getByRole('button', { name: 'Actualiser' }).click();
  await expect(page.getByTestId('status-overall')).toHaveText('Opérationnel');
});

for (const path of ['/fr/dashboard', '/ar/dashboard', '/en/status']) {
  test(`aucune violation d’accessibilité WCAG A/AA sur ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
  });
}
