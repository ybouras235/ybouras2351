import { type APIRequestContext, type Page } from '@playwright/test';
import { Queue } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { E2E } from './environment';

export const PASSWORD = 'mot-de-passe-e2e-2026';

/** Adresse unique par test : les tests s'exécutent en parallèle sur la même base. */
export function uniqueEmail(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8)}@e2e.test`;
}

interface MailJob {
  template: string;
  to: string;
  params: { link?: string } & Record<string, unknown>;
}

let queue: Queue<MailJob> | undefined;

/**
 * Lien du dernier email mis en file pour un destinataire. Aucun worker ne tourne pendant les
 * tests e2e : les emails restent dans la file Redis dédiée, où on les lit.
 */
export async function mailLink(to: string, template: string): Promise<string> {
  const url = new URL(E2E.redisUrl);
  queue ??= new Queue<MailJob>('mail', {
    connection: {
      host: url.hostname,
      port: Number(url.port || 6379),
      db: Number(url.pathname.slice(1)),
    },
  });
  for (let attempt = 0; attempt < 20; attempt++) {
    const jobs = await queue.getJobs(['waiting', 'delayed', 'prioritized']);
    const job = jobs
      .filter((j) => j.data.to === to && j.data.template === template)
      .sort((a, b) => b.timestamp - a.timestamp)[0];
    if (job?.data.params.link) return job.data.params.link;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`Aucun email « ${template} » pour ${to}`);
}

const csrf = { 'x-fp-csrf': '1' };

/**
 * Crée par l'API un compte vérifié et connecté, et éventuellement son organisation.
 * `request` partage ses cookies avec la page : la page est ensuite connectée.
 */
export async function signUpViaApi(
  request: APIRequestContext,
  options: { email?: string; fullName?: string; organization?: string } = {},
): Promise<{ email: string; orgId: string | null }> {
  const email = options.email ?? uniqueEmail('owner');
  await request.post('/api/v1/auth/register', {
    headers: csrf,
    data: { fullName: options.fullName ?? '[DEMO] Karim Benali', email, password: PASSWORD },
  });
  const token = new URL(await mailLink(email, 'email-verification')).hash.replace('#token=', '');
  await request.post('/api/v1/auth/verify-email', {
    headers: csrf,
    data: { token: decodeURIComponent(token) },
  });
  const login = await request.post('/api/v1/auth/login', {
    headers: csrf,
    data: { email, password: PASSWORD },
  });
  if (!login.ok()) throw new Error(`Connexion impossible pour ${email}`);
  if (!options.organization) return { email, orgId: null };
  const org = await request.post('/api/v1/orgs', {
    headers: csrf,
    data: { legalName: options.organization },
  });
  return { email, orgId: ((await org.json()) as { id: string }).id };
}

/** Ouvre le tiroir de navigation sur petit écran (toujours visible sur desktop). */
export async function openNavigationIfCollapsed(page: Page): Promise<void> {
  const menuButton = page.getByRole('button', { name: /Ouvrir le menu|Open menu|فتح القائمة/ });
  if (await menuButton.isVisible()) await menuButton.click();
}

/** Les liens des emails pointent vers le frontend de test : on n'en garde que le chemin. */
export function pathOf(link: string): string {
  const url = new URL(link);
  return `${url.pathname}${url.hash}`;
}
