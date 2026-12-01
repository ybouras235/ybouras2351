import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  mailLink,
  openNavigationIfCollapsed,
  PASSWORD,
  pathOf,
  signUpViaApi,
  uniqueEmail,
} from './support/helpers';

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
];

test('la navigation contient les 11 modules, les paramètres en bas, et indique la page courante', async ({
  page,
}) => {
  const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas' });
  await page.goto(`/fr/o/${orgId ?? ''}/dashboard`);
  await openNavigationIfCollapsed(page);
  const nav = page.getByRole('navigation', { name: 'Navigation principale' });
  for (const label of NAV_LABELS_FR) {
    await expect(nav.getByRole('link', { name: label, exact: true })).toBeVisible();
  }
  const account = page.getByRole('navigation', { name: 'Navigation du compte' });
  await expect(account.getByRole('link', { name: 'Paramètres', exact: true })).toBeVisible();
  await nav.getByRole('link', { name: 'Trésorerie', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Trésorerie' })).toBeVisible();
  await openNavigationIfCollapsed(page);
  await expect(nav.getByRole('link', { name: 'Trésorerie', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
});

test('l’arabe s’affiche de droite à gauche et le changement de langue conserve la page', async ({
  page,
}) => {
  const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas' });
  await page.goto(`/fr/o/${orgId ?? ''}/budgets`);
  // Attendre l'hydratation : sinon le changement de langue n'est pas encore écouté.
  await page.waitForLoadState('networkidle');
  await page.getByLabel('Langue').selectOption('ar');
  await expect(page).toHaveURL(new RegExp(`/ar/o/${orgId ?? ''}/budgets$`));
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await expect(page.getByRole('heading', { level: 1, name: 'الميزانيات' })).toBeVisible();
});

test('un utilisateur ne peut pas ouvrir l’organisation d’un autre (404)', async ({
  page,
  browser,
}) => {
  const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas' });
  const other = await browser.newContext({ baseURL: test.info().project.use.baseURL ?? '' });
  await signUpViaApi(other.request, { organization: '[DEMO] Rif' });
  const otherPage = await other.newPage();
  const response = await otherPage.goto(`/fr/o/${orgId ?? ''}/dashboard`);
  expect(response?.status()).toBe(404);
  await other.close();
  await page.close();
});

test('invitation d’un comptable : envoi, acceptation par un nouveau compte, gestion du rôle', async ({
  page,
  browser,
}) => {
  const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas Distribution' });
  const accountantEmail = uniqueEmail('comptable');

  await page.goto(`/fr/o/${orgId ?? ''}/settings/members`);
  await page.getByLabel('Adresse email').fill(accountantEmail);
  await page.getByLabel('Rôle', { exact: true }).selectOption('ACCOUNTANT');
  await page.getByRole('button', { name: 'Envoyer l’invitation' }).click();
  await expect(page.getByText(`Invitation envoyée à ${accountantEmail}.`)).toBeVisible();
  await expect(page.getByTestId(`invitation-${accountantEmail}`)).toContainText('Comptable');

  // L'invité ouvre le lien dans son propre navigateur et crée son compte.
  const invitee = await browser.newContext({
    baseURL: test.info().project.use.baseURL ?? '',
    locale: 'fr-FR',
  });
  const inviteePage = await invitee.newPage();
  await inviteePage.goto(pathOf(await mailLink(accountantEmail, 'invitation')));
  await expect(inviteePage.getByTestId('invitation-summary')).toContainText(
    '[DEMO] Karim Benali vous invite à rejoindre « [DEMO] Atlas Distribution » avec le rôle Comptable.',
  );
  await inviteePage.getByRole('link', { name: 'Créer un compte' }).click();
  await inviteePage.getByLabel('Nom complet').fill('[DEMO] Salma Comptable');
  await inviteePage.getByLabel('Adresse email').fill(accountantEmail);
  await inviteePage.getByLabel('Mot de passe').fill(PASSWORD);
  await inviteePage.getByRole('button', { name: 'Créer mon compte' }).click();

  await expect(inviteePage).toHaveURL(/\/fr\/invitation$/);
  await inviteePage.getByRole('button', { name: 'Accepter l’invitation' }).click();
  await expect(inviteePage).toHaveURL(new RegExp(`/fr/o/${orgId ?? ''}/dashboard$`));
  // Accepter l'invitation reçue par email confirme l'adresse : pas de bandeau.
  await expect(inviteePage.getByText(/Confirmez votre adresse/)).toHaveCount(0);

  // Le comptable consulte les paramètres en lecture seule.
  await inviteePage.goto(`/fr/o/${orgId ?? ''}/settings`);
  await expect(
    inviteePage.getByText('Votre rôle permet de consulter ces paramètres, pas de les modifier.'),
  ).toBeVisible();
  await expect(inviteePage.getByLabel('Raison sociale')).toBeDisabled();

  // L'Owner voit le nouveau membre et change son rôle.
  await page.reload();
  const row = page.getByTestId(`member-${accountantEmail}`);
  await expect(row).toContainText('[DEMO] Salma Comptable');
  await row.getByLabel('Rôle de [DEMO] Salma Comptable').selectOption('FINANCE_MANAGER');
  await expect(page.getByText('Rôle mis à jour.')).toBeVisible();

  // Retrait avec confirmation.
  await row.getByRole('button', { name: 'Retirer' }).click();
  const dialog = page.getByRole('dialog', { name: 'Retirer ce membre ?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Retirer' }).click();
  await expect(page.getByText('Membre retiré.')).toBeVisible();
  await expect(row).toHaveCount(0);

  await inviteePage.reload();
  await expect(inviteePage.getByRole('heading', { name: '404' })).toBeVisible();
  await invitee.close();
});

test('l’Owner modifie les paramètres et retrouve la trace dans le journal d’audit', async ({
  page,
}) => {
  const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas' });
  await page.goto(`/fr/o/${orgId ?? ''}/settings`);
  await page.getByLabel('Secteur d’activité').fill('Distribution');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Paramètres enregistrés.')).toBeVisible();

  await page.getByRole('link', { name: 'Journal d’audit' }).click();
  await expect(page.getByRole('cell', { name: 'Paramètres modifiés' })).toBeVisible();
  await expect(page.getByRole('cell', { name: 'Organisation créée' })).toBeVisible();
});

test('la page d’état est publique et voit l’API', async ({ page }) => {
  await page.goto('/fr/status');
  await expect(page.getByTestId('status-overall')).toHaveText('Opérationnel');
});

test('le premier élément atteint au clavier est le lien d’évitement', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'Navigation clavier testée sur desktop');
  const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas' });
  await page.goto(`/fr/o/${orgId ?? ''}/dashboard`);
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Aller au contenu principal' })).toBeFocused();
});

test.describe('accessibilité WCAG 2.1 A/AA', () => {
  const pages = [
    { name: 'connexion', path: () => '/fr/login', auth: false },
    { name: 'inscription (arabe)', path: () => '/ar/register', auth: false },
    { name: 'tableau de bord', path: (id: string) => `/fr/o/${id}/dashboard`, auth: true },
    { name: 'tableau de bord (arabe)', path: (id: string) => `/ar/o/${id}/dashboard`, auth: true },
    { name: 'paramètres', path: (id: string) => `/fr/o/${id}/settings`, auth: true },
    { name: 'membres', path: (id: string) => `/fr/o/${id}/settings/members`, auth: true },
    { name: 'journal d’audit', path: (id: string) => `/en/o/${id}/settings/audit`, auth: true },
  ];

  for (const target of pages) {
    test(`aucune violation sur la page ${target.name}`, async ({ page }) => {
      const orgId = target.auth
        ? ((await signUpViaApi(page.request, { organization: '[DEMO] Atlas' })).orgId ?? '')
        : '';
      await page.goto(target.path(orgId));
      await page.waitForLoadState('networkidle');
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)).toEqual([]);
    });
  }
});
