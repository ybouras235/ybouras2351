import AxeBuilder from '@axe-core/playwright';
import { expect, type Locator, type Page, test } from '@playwright/test';
import { signUpViaApi } from './support/helpers';

async function width(locator: Locator): Promise<number> {
  return (await locator.boundingBox())?.width ?? 0;
}

/** La sidebar ne recouvre jamais le contenu principal. */
async function expectContentNotCovered(page: Page): Promise<void> {
  const sidebar = await page.locator('#sidebar').boundingBox();
  const main = await page.locator('#main-content').boundingBox();
  expect(sidebar && main && main.x >= sidebar.x + sidebar.width).toBe(true);
}

test.describe('sidebar sur desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'Comportement desktop');

  test('se réduit et se déploie, mémorise l’état et ne masque jamais le contenu', async ({
    page,
  }) => {
    const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas' });
    await page.goto(`/fr/o/${orgId ?? ''}/dashboard`);
    const sidebar = page.locator('#sidebar');
    const nav = page.getByRole('navigation', { name: 'Navigation principale' });

    // 1280 px : étendue par défaut.
    await expect(nav.getByText('Transactions', { exact: true })).toBeVisible();
    expect(await width(sidebar)).toBeGreaterThan(200);
    await expectContentNotCovered(page);

    await page.getByRole('button', { name: 'Réduire le menu' }).click();
    await expect(page.getByRole('button', { name: 'Déployer le menu' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await expect(nav.getByText('Transactions', { exact: true })).toBeHidden();
    await expect.poll(() => width(sidebar)).toBeLessThan(100);
    await expectContentNotCovered(page);
    // Les liens gardent leur nom accessible en mode compact.
    await expect(nav.getByRole('link', { name: 'Transactions' })).toBeVisible();

    await page.reload();
    await expect.poll(() => width(sidebar)).toBeLessThan(100);

    await page.getByRole('button', { name: 'Déployer le menu' }).click();
    await expect(nav.getByText('Transactions', { exact: true })).toBeVisible();
    await expect.poll(() => width(sidebar)).toBeGreaterThan(200);
  });

  test('affiche une infobulle en mode compact, à la souris comme au clavier', async ({ page }) => {
    const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas' });
    await page.goto(`/fr/o/${orgId ?? ''}/dashboard`);
    await page.getByRole('button', { name: 'Réduire le menu' }).click();
    const nav = page.getByRole('navigation', { name: 'Navigation principale' });

    await nav.getByRole('link', { name: 'Budgets' }).hover();
    await expect(page.getByTestId('sidebar-tooltip')).toHaveText('Budgets');

    await page.mouse.move(900, 400);
    await expect(page.getByTestId('sidebar-tooltip')).toHaveCount(0);
    await nav.getByRole('link', { name: 'Revenus' }).focus();
    await expect(page.getByTestId('sidebar-tooltip')).toHaveText('Revenus');
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('sidebar-tooltip')).toHaveCount(0);
  });

  test('la capsule claire suit la page active', async ({ page }) => {
    const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas' });
    await page.goto(`/fr/o/${orgId ?? ''}/dashboard`);
    const nav = page.getByRole('navigation', { name: 'Navigation principale' });
    const capsule = nav.getByTestId('sidebar-capsule');

    for (const label of ['Créances', 'Revenus']) {
      const link = nav.getByRole('link', { name: label });
      await link.click();
      await expect(link).toHaveAttribute('aria-current', 'page');
      await expect
        .poll(async () => {
          const [c, l] = await Promise.all([capsule.boundingBox(), link.boundingBox()]);
          return c && l ? Math.abs(c.y - l.y) : Infinity;
        })
        .toBeLessThan(2);
    }
  });

  test('bascule d’un espace de travail à l’autre', async ({ page }) => {
    const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas' });
    const other = await page.request.post('/api/v1/orgs', {
      headers: { 'x-fp-csrf': '1' },
      data: { legalName: '[DEMO] Rif Conseil' },
    });
    const otherId = ((await other.json()) as { id: string }).id;
    await page.goto(`/fr/o/${orgId ?? ''}/dashboard`);

    const workspaces = page.getByRole('navigation', { name: 'Espaces de travail' });
    await expect(workspaces.getByRole('link', { name: '[DEMO] Atlas' })).toHaveAttribute(
      'aria-current',
      'true',
    );
    await workspaces.getByRole('link', { name: '[DEMO] Rif Conseil' }).click();
    await expect(page).toHaveURL(new RegExp(`/fr/o/${otherId}/dashboard$`));
    await expect(page.getByTestId('current-organization')).toHaveText('[DEMO] Rif Conseil');
  });

  test('en arabe, la sidebar est à droite du contenu', async ({ page }) => {
    const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas' });
    await page.goto(`/ar/o/${orgId ?? ''}/dashboard`);
    const sidebar = await page.locator('#sidebar').boundingBox();
    const main = await page.locator('#main-content').boundingBox();
    expect(sidebar && main && sidebar.x >= main.x + main.width).toBe(true);
  });

  test('aucune violation d’accessibilité en mode compact', async ({ page }) => {
    const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas' });
    await page.goto(`/fr/o/${orgId ?? ''}/settings`);
    await page.getByRole('button', { name: 'Réduire le menu' }).click();
    await page.waitForTimeout(400);
    const results = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
  });
});

test.describe('sidebar sur tablette', () => {
  test.skip(({ isMobile }) => isMobile, 'Format tablette simulé depuis le projet desktop');
  test.use({ viewport: { width: 1024, height: 768 } });

  test('est compacte par défaut et peut se déployer', async ({ page }) => {
    const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas' });
    await page.goto(`/fr/o/${orgId ?? ''}/dashboard`);
    const sidebar = page.locator('#sidebar');
    await expect.poll(() => width(sidebar)).toBeLessThan(100);
    await expectContentNotCovered(page);
    await page.getByRole('button', { name: 'Déployer le menu' }).click();
    await expect.poll(() => width(sidebar)).toBeGreaterThan(200);
    await expectContentNotCovered(page);
  });
});

test.describe('sidebar sur mobile', () => {
  test.skip(({ isMobile }) => !isMobile, 'Comportement mobile');

  test('tiroir : ouverture, fermeture par le voile, par Échap et après navigation', async ({
    page,
  }) => {
    const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas' });
    await page.goto(`/fr/o/${orgId ?? ''}/dashboard`);
    const sidebar = page.locator('#sidebar');
    const openButton = page.getByRole('button', { name: 'Ouvrir le menu' });

    await expect(sidebar).toBeHidden();
    await openButton.click();
    await expect(sidebar).toBeVisible();
    await expect(openButton).toHaveAttribute('aria-expanded', 'true');
    await page.getByTestId('sidebar-overlay').click({ position: { x: 380, y: 400 } });
    await expect(sidebar).toBeHidden();

    await openButton.click();
    await page.keyboard.press('Escape');
    await expect(sidebar).toBeHidden();
    await expect(openButton).toBeFocused();

    await openButton.click();
    await page
      .getByRole('navigation', { name: 'Navigation principale' })
      .getByRole('link', { name: 'Budgets' })
      .click();
    await expect(page).toHaveURL(new RegExp(`/fr/o/${orgId ?? ''}/budgets$`));
    await expect(sidebar).toBeHidden();
    await expect(page.getByRole('heading', { level: 1, name: 'Budgets' })).toBeVisible();
  });
});
