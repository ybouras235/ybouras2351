import { Redis } from 'ioredis';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { E2E } from './environment';

/** Applique les migrations sur la base e2e et repart d'un état vide (base + Redis n°14). */
export default async function globalSetup(): Promise<void> {
  const apiDir = resolve(import.meta.dirname, '../../../api');
  const env = { ...process.env, DATABASE_URL: E2E.databaseUrl };
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: apiDir,
    env,
    stdio: 'pipe',
  });
  execFileSync(
    'pnpm',
    ['exec', 'prisma', 'db', 'execute', '--stdin', '--schema', 'prisma/schema.prisma'],
    {
      cwd: apiDir,
      env,
      stdio: 'pipe',
      input:
        'TRUNCATE TABLE budget_lines, budgets, import_rows, payments, documents, transactions, import_batches, counterparties, exchange_rates, categories, financial_accounts, audit_logs, invitations, organization_members, organizations, user_tokens, sessions, users RESTART IDENTITY CASCADE;',
    },
  );
  const redis = new Redis(E2E.redisUrl);
  await redis.flushdb();
  redis.disconnect();
}
