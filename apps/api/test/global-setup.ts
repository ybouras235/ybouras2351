import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { testEnv } from './test-env';

/** Applique les migrations sur la base de test avant l'exécution des tests d'intégration. */
export default function setup(): void {
  const env = testEnv();
  execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy'], {
    cwd: resolve(__dirname, '..'),
    env: { ...process.env, DATABASE_URL: env.DATABASE_URL },
    stdio: 'pipe',
  });
}
