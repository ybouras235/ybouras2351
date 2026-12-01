import { expect, test } from '@playwright/test';
import {
  mailLink,
  openNavigationIfCollapsed,
  PASSWORD,
  pathOf,
  signUpViaApi,
  uniqueEmail,
} from './support/helpers';

test('un visiteur non connecté est redirigé vers la connexion', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/fr\/login$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Connexion' })).toBeVisible();
});

test('parcours d’inscription : compte, confirmation de l’email, organisation, tableau de bord', async ({
  page,
}) => {
  const email = uniqueEmail('inscription');

  await page.goto('/fr/register');
  await page.getByLabel('Nom complet').fill('[DEMO] Amina Alaoui');
  await page.getByLabel('Adresse email').fill(email);
  await page.getByLabel('Mot de passe').fill(PASSWORD);
  await page.getByRole('button', { name: 'Créer mon compte' }).click();

  // Connectée mais adresse non confirmée : la création d'organisation est bloquée.
  await expect(page).toHaveURL(/\/fr\/onboarding$/);
  await expect(page.getByText(`Confirmez votre adresse ${email}`)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Créer l’organisation' })).toBeDisabled();

  await page.goto(pathOf(await mailLink(email, 'email-verification')));
  await expect(page.getByText('Votre adresse email est confirmée.')).toBeVisible();
  // Le jeton est retiré de la barre d'adresse.
  expect(page.url()).not.toContain('token=');
  await page.getByRole('link', { name: 'Continuer' }).click();

  await expect(page).toHaveURL(/\/fr\/onboarding$/);
  await page.getByLabel('Raison sociale').fill('[DEMO] Atlas Distribution SARL');
  await expect(page.getByLabel('Devise de base')).toHaveValue('MAD');
  await page.getByRole('button', { name: 'Créer l’organisation' }).click();

  await expect(page).toHaveURL(/\/fr\/o\/[0-9a-f-]{36}\/dashboard$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Tableau de bord' })).toBeVisible();
});

test('les erreurs de validation sont affichées et associées aux champs', async ({ page }) => {
  await page.goto('/fr/register');
  await page.getByLabel('Adresse email').fill('pas-un-email');
  await page.getByLabel('Mot de passe').fill('court');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  const password = page.getByLabel('Mot de passe');
  await expect(password).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByLabel('Adresse email')).toHaveAttribute('aria-invalid', 'true');
});

test('connexion refusée puis réussie, et déconnexion', async ({ page }) => {
  const { email, orgId } = await signUpViaApi(page.request, { organization: '[DEMO] Atlas' });
  await page.request.post('/api/v1/auth/logout', { headers: { 'x-fp-csrf': '1' } });

  await page.goto('/fr/login');
  await page.getByLabel('Adresse email').fill(email);
  await page.getByLabel('Mot de passe').fill('mauvais-mot-de-passe');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'incorrect' })).toHaveText(
    'Email ou mot de passe incorrect.',
  );

  await page.getByLabel('Mot de passe').fill(PASSWORD);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(new RegExp(`/fr/o/${orgId ?? ''}/dashboard$`));

  // La déconnexion est dans le pied de la sidebar (dans le tiroir sur mobile).
  await openNavigationIfCollapsed(page);
  await page.getByRole('button', { name: 'Se déconnecter' }).click();
  await expect(page).toHaveURL(/\/fr\/login$/);
  await page.goto(`/fr/o/${orgId ?? ''}/dashboard`);
  await expect(page).toHaveURL(/\/fr\/login$/);
});

test('mot de passe oublié : lien reçu, nouveau mot de passe, reconnexion', async ({ page }) => {
  const { email } = await signUpViaApi(page.request);

  await page.goto('/fr/forgot-password');
  await page.getByLabel('Adresse email').fill(email);
  await page.getByRole('button', { name: 'Envoyer le lien' }).click();
  await expect(page.getByText(/un lien de réinitialisation vient d’être envoyé/)).toBeVisible();

  await page.goto(pathOf(await mailLink(email, 'password-reset')));
  await page.getByLabel('Nouveau mot de passe').fill('un-tout-nouveau-mot-de-passe');
  await page.getByLabel('Confirmer le mot de passe').fill('un-autre-mot-de-passe');
  await page.getByRole('button', { name: 'Enregistrer le mot de passe' }).click();
  await expect(page.getByText('Les deux mots de passe ne correspondent pas.')).toBeVisible();

  await page.getByLabel('Confirmer le mot de passe').fill('un-tout-nouveau-mot-de-passe');
  await page.getByRole('button', { name: 'Enregistrer le mot de passe' }).click();
  await expect(page.getByText(/Votre mot de passe a été modifié/)).toBeVisible();

  await page.getByRole('link', { name: 'Retour à la connexion' }).click();
  await page.getByLabel('Adresse email').fill(email);
  await page.getByLabel('Mot de passe').fill('un-tout-nouveau-mot-de-passe');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/fr\/onboarding$/);
});
