import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { mailLink, PASSWORD, signUpViaApi, uniqueEmail } from './support/helpers';

const csrf = { 'x-fp-csrf': '1' };

const axeViolations = async (page: Page) =>
  (
    await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
  ).violations.map((v) => `${v.id}: ${v.help}`);

test('la cloche signale les notifications, le panneau et la page permettent de les lire', async ({
  page,
  browser,
}) => {
  const { orgId } = await signUpViaApi(page.request, {
    organization: '[DEMO] Atlas',
    fullName: '[DEMO] Salma',
  });
  const guestContext = await browser.newContext({
    baseURL: test.info().project.use.baseURL ?? '',
  });
  const guestEmail = uniqueEmail('invite');
  const guest = await signUpViaApi(guestContext.request, {
    email: guestEmail,
    fullName: '[DEMO] Karim',
    organization: '[DEMO] Karim Conseil',
  });

  // Invitation d'un utilisateur déjà inscrit : elle apparaît aussi dans ses notifications.
  await page.request.post(`/api/v1/orgs/${orgId ?? ''}/invitations`, {
    headers: csrf,
    data: { email: guestEmail, role: 'ANALYST' },
  });
  const guestPage = await guestContext.newPage();
  await guestPage.goto(`/fr/o/${guest.orgId ?? ''}/dashboard`);
  const bell = guestPage.getByTestId('notification-bell');
  await expect(bell).toHaveAccessibleName('Notifications, 1 non lue');
  await bell.click();
  const panel = guestPage.getByRole('region', { name: 'Notifications' });
  // Les valeurs insérées sont isolées (bidi) : on vérifie les morceaux du texte.
  await expect(panel.getByText(/Invitation à rejoindre .*\[DEMO\] Atlas/)).toBeVisible();
  await expect(panel.getByText('Personnel')).toBeVisible();
  await guestPage.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(bell).toBeFocused();

  // Acceptation : le propriétaire est prévenu de l'arrivée du nouveau membre.
  const token = new URL(await mailLink(guestEmail, 'invitation')).hash.replace('#token=', '');
  await guestContext.request.post('/api/v1/invitations/accept', {
    headers: csrf,
    data: { token: decodeURIComponent(token) },
  });
  await page.goto(`/fr/o/${orgId ?? ''}/notifications`);
  await expect(page.getByRole('heading', { level: 1, name: 'Notifications' })).toBeVisible();
  const item = page.getByTestId('notification').filter({ hasText: 'Nouveau membre' });
  await expect(item).toContainText('[DEMO] Karim');
  await expect(item).toContainText('a rejoint l’organisation avec le rôle');
  await expect(item).toContainText('Analyste');
  await expect(item).toHaveAttribute('data-unread', 'true');
  await expect(page.getByTestId('notification-bell')).toHaveAccessibleName(
    'Notifications, 1 non lue',
  );
  expect(await axeViolations(page)).toEqual([]);

  await page.getByRole('button', { name: 'Tout marquer comme lu' }).click();
  await expect(item).toHaveAttribute('data-unread', 'false');
  await page.getByRole('button', { name: 'Non lues', exact: true }).click();
  await expect(page.getByText('Tout est lu.')).toBeVisible();

  // Préférences : un type essentiel n'est pas modifiable.
  await expect(page.getByLabel('Suppression d’une organisation programmée')).toBeDisabled();
  const overdue = page.getByLabel('Facture client en retard');
  await expect(overdue).toBeChecked();
  await overdue.uncheck();
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page.getByText('Préférences enregistrées.')).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Facture client en retard')).not.toBeChecked();

  await guestContext.close();
});

test('export complet des données et suppression programmée puis annulée', async ({ page }) => {
  const { orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas Export' });
  await page.goto(`/fr/o/${orgId ?? ''}/settings/data`);
  await expect(page.getByRole('heading', { name: 'Exporter toutes les données' })).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('data-export').click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^financepilot-export-\d{4}-\d{2}-\d{2}\.zip$/);

  await page.getByRole('button', { name: 'Supprimer l’organisation…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Supprimer définitivement l’organisation ?' });
  await dialog
    .getByLabel('Nom de l’organisation ([DEMO] Atlas Export)')
    .fill('[DEMO] Atlas Export');
  await dialog.getByLabel('Votre mot de passe').fill('mauvais-mot-de-passe');
  await dialog.getByRole('button', { name: 'Programmer la suppression' }).click();
  await expect(dialog.getByText('Mot de passe incorrect.')).toBeVisible();
  expect(await axeViolations(page)).toEqual([]);

  await dialog.getByLabel('Votre mot de passe').fill(PASSWORD);
  await dialog.getByRole('button', { name: 'Programmer la suppression' }).click();
  const banner = page.getByTestId('deletion-banner');
  await expect(banner).toContainText('Cette organisation sera supprimée définitivement le');
  await expect(page.getByText(/Suppression programmée pour le/)).toBeVisible();

  // Le bandeau suit l'utilisateur dans toute l'organisation pendant le délai de grâce.
  await page.goto(`/fr/o/${orgId ?? ''}/dashboard`);
  await expect(page.getByTestId('deletion-banner')).toBeVisible();
  await page.getByTestId('deletion-banner').getByRole('link', { name: 'Gérer' }).click();
  await page.getByRole('button', { name: 'Annuler la suppression' }).click();
  await expect(page.getByText('Suppression annulée.')).toBeVisible();
  await expect(page.getByTestId('deletion-banner')).toBeHidden();
});
