import { type Env, validateEnv } from '../src/config/env.schema';
import { loadRootEnvFile } from '../src/config/load-env-file';

/**
 * Configuration des tests d'intégration : base de test dédiée (TEST_DATABASE_URL),
 * jamais la base de développement.
 */
export function testEnv(overrides: Partial<Record<keyof Env, string>> = {}): Env {
  loadRootEnvFile(__dirname);
  const testDatabaseUrl = process.env.TEST_DATABASE_URL;
  if (!testDatabaseUrl) {
    throw new Error('TEST_DATABASE_URL doit être défini pour les tests d’intégration');
  }
  return validateEnv({
    ...process.env,
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    DATABASE_URL: testDatabaseUrl,
    REDIS_URL: process.env.TEST_REDIS_URL ?? isolatedRedisUrl(process.env.REDIS_URL),
    SESSION_SECRET: process.env.SESSION_SECRET ?? 'test-only-secret-test-only-secret-000000',
    ...overrides,
  });
}

/**
 * Base Redis dédiée aux tests (index 15) : un worker de développement qui tourne en parallèle
 * ne consomme pas les jobs des tests, et inversement.
 */
function isolatedRedisUrl(redisUrl: string | undefined): string {
  const url = new URL(redisUrl ?? 'redis://localhost:6379');
  url.pathname = '/15';
  return url.toString();
}
