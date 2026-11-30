import { describe, expect, it } from 'vitest';
import { ConfigValidationError, validateEnv } from './env.schema';

const valid = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  SESSION_SECRET: 'x'.repeat(32),
  SMTP_HOST: 'localhost',
  SMTP_FROM: 'FinancePilot <no-reply@example.test>',
};

describe('validateEnv', () => {
  it('applique les valeurs par défaut', () => {
    const env = validateEnv(valid);
    expect(env).toMatchObject({
      NODE_ENV: 'development',
      LOG_LEVEL: 'info',
      API_PORT: 3001,
      WEB_ORIGIN: 'http://localhost:3000',
      RATE_LIMIT_TTL_SECONDS: 60,
      RATE_LIMIT_MAX: 300,
      AUTH_RATE_LIMIT_MAX: 10,
      SESSION_TTL_DAYS: 14,
      TRUST_PROXY: 'loopback',
      SMTP_PORT: 1025,
      SMTP_SECURE: false,
    });
  });

  it('convertit les nombres fournis sous forme de chaînes', () => {
    expect(validateEnv({ ...valid, API_PORT: '4000' }).API_PORT).toBe(4000);
  });

  it('refuse de démarrer sans les variables obligatoires, avec un message lisible', () => {
    try {
      validateEnv({});
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigValidationError);
      const { issues, message } = error as ConfigValidationError;
      expect(issues).toHaveLength(5);
      expect(message).toContain('DATABASE_URL est obligatoire');
      expect(message).toContain('REDIS_URL est obligatoire');
      expect(message).toContain('SESSION_SECRET est obligatoire');
    }
  });

  it.each([
    [{ DATABASE_URL: 'mysql://localhost/db' }, 'DATABASE_URL'],
    [{ REDIS_URL: 'http://localhost' }, 'REDIS_URL'],
    [{ SESSION_SECRET: 'court' }, 'SESSION_SECRET'],
    [{ API_PORT: '70000' }, 'API_PORT'],
    [{ NODE_ENV: 'staging' }, 'NODE_ENV'],
    [{ NODE_ENV: 'production', SESSION_SECRET: `dev-only-${'x'.repeat(32)}` }, 'SESSION_SECRET'],
  ])('rejette une configuration invalide (%o)', (override, field) => {
    expect(() => validateEnv({ ...valid, ...override })).toThrow(field);
  });

  it('accepte un secret robuste en production', () => {
    expect(validateEnv({ ...valid, NODE_ENV: 'production' }).NODE_ENV).toBe('production');
  });
});
