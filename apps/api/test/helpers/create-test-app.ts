import { getQueueToken } from '@nestjs/bullmq';
import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { type Queue } from 'bullmq';
import { Redis } from 'ioredis';
import request from 'supertest';
import { type App } from 'supertest/types';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/bootstrap';
import { type Env } from '../../src/config/env.schema';
import { PrismaService } from '../../src/infra/prisma/prisma.service';
import { QueueName } from '../../src/infra/queue/queues';
import { REDIS_CLIENT } from '../../src/infra/redis/redis.module';
import { type MailJobData } from '../../src/modules/mail/mail.service';
import { type MailTemplate } from '../../src/modules/mail/templates';

/** Démarre l'application HTTP complète (mêmes modules et configuration qu'en production). */
export async function createTestApp(env: Env): Promise<INestApplication> {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(env)] }).compile();
  const app = moduleRef.createNestApplication({ logger: false });
  configureApp(app, env);
  await app.init();
  return app;
}

/** Client HTTP Supertest typé vers l'application de test. */
export function api(app: INestApplication): ReturnType<typeof request> {
  return request(app.getHttpServer() as App);
}

/**
 * Client « navigateur » : conserve les cookies entre requêtes et envoie l'en-tête anti-CSRF,
 * comme le fait le frontend.
 */
export function browser(app: INestApplication): ReturnType<typeof request.agent> {
  return request.agent(app.getHttpServer() as App).set('x-fp-csrf', '1');
}

const TABLES = [
  'budget_lines',
  'budgets',
  'import_rows',
  'payments',
  'documents',
  'transactions',
  'import_batches',
  'counterparties',
  'exchange_rates',
  'categories',
  'financial_accounts',
  'notifications',
  'notification_preferences',
  'audit_logs',
  'invitations',
  'organization_members',
  'organizations',
  'user_tokens',
  'sessions',
  'users',
];

/** Remet la base de test et la base Redis de test à zéro (à appeler avant chaque test). */
export async function resetState(app: INestApplication): Promise<void> {
  await app
    .get(PrismaService)
    .$executeRawUnsafe(
      `TRUNCATE TABLE ${TABLES.map((t) => `"${t}"`).join(', ')} RESTART IDENTITY CASCADE`,
    );
  await app.get<Redis>(REDIS_CLIENT).flushdb();
}

/**
 * Dernier email mis en file pour un destinataire (le worker ne tourne pas pendant les tests
 * d'API : les jobs restent dans la file).
 */
export async function lastMail<T extends MailTemplate>(
  app: INestApplication,
  to: string,
  template: T,
): Promise<MailJobData<T> & { token: string | null }> {
  const queue = app.get<Queue<MailJobData>>(getQueueToken(QueueName.MAIL));
  const jobs = await queue.getJobs(['waiting', 'delayed', 'prioritized', 'paused']);
  const match = jobs
    .filter((job) => job.data.to === to && job.data.template === template)
    .sort((a, b) => b.timestamp - a.timestamp)[0];
  if (!match) throw new Error(`Aucun email « ${template} » pour ${to}`);
  const link = (match.data.params as { link?: string }).link ?? '';
  const token = /#token=([^&]+)/.exec(link)?.[1];
  return { ...(match.data as MailJobData<T>), token: token ? decodeURIComponent(token) : null };
}

export async function mailCount(app: INestApplication): Promise<number> {
  const queue = app.get<Queue<MailJobData>>(getQueueToken(QueueName.MAIL));
  return queue.getJobCountByTypes('waiting', 'delayed', 'prioritized', 'paused');
}

export const PASSWORD = 'mot-de-passe-solide-2026';

/** Inscrit, vérifie et connecte un utilisateur via l'API ; renvoie un client connecté. */
export async function signUp(
  app: INestApplication,
  email: string,
  options: { fullName?: string; verify?: boolean } = {},
): Promise<{ client: ReturnType<typeof browser>; userId: string }> {
  const client = browser(app);
  await client
    .post('/api/v1/auth/register')
    .send({
      fullName: options.fullName ?? `[DEMO] ${email.split('@')[0] ?? ''}`,
      email,
      password: PASSWORD,
    })
    .expect(202);
  if (options.verify !== false) {
    const mail = await lastMail(app, email, 'email-verification');
    await client.post('/api/v1/auth/verify-email').send({ token: mail.token }).expect(204);
  }
  const login = await client
    .post('/api/v1/auth/login')
    .send({ email, password: PASSWORD })
    .expect(200);
  return { client, userId: (login.body as { user: { id: string } }).user.id };
}

/** Crée une organisation de démonstration et renvoie son identifiant. */
export async function createOrganization(
  client: ReturnType<typeof browser>,
  legalName = '[DEMO] Atlas Distribution SARL',
): Promise<string> {
  const response = await client.post('/api/v1/orgs').send({ legalName }).expect(201);
  return (response.body as { id: string }).id;
}
