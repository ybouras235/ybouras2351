/** Configuration de la pile de test de bout en bout (jamais la base ni le Redis de développement). */
const apiPort = 3101;
const webPort = 3100;
const redisBase = process.env.REDIS_URL ?? 'redis://localhost:6379';
const redisUrl = `${redisBase.replace(/\/\d*$/, '')}/14`;
const databaseUrl =
  process.env.E2E_DATABASE_URL ??
  'postgresql://financepilot:financepilot@localhost:5432/financepilot_e2e?schema=public';

export const E2E = {
  apiPort,
  webPort,
  apiUrl: `http://localhost:${apiPort}`,
  webUrl: `http://localhost:${webPort}`,
  databaseUrl,
  redisUrl,
  apiEnv: {
    NODE_ENV: 'test',
    LOG_LEVEL: 'warn',
    API_PORT: String(apiPort),
    WEB_ORIGIN: `http://localhost:${webPort}`,
    DATABASE_URL: databaseUrl,
    REDIS_URL: redisUrl,
    SESSION_SECRET: 'e2e-only-secret-e2e-only-secret-e2e-0000',
    SMTP_HOST: 'localhost',
    SMTP_FROM: 'FinancePilot E2E <no-reply@financepilot.test>',
    // Nombreuses connexions depuis la même IP pendant les tests.
    AUTH_RATE_LIMIT_MAX: '10000',
    RATE_LIMIT_MAX: '100000',
  },
} as const;
