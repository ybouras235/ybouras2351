import { type INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { healthResponseSchema, problemDetailsSchema } from '@financepilot/contracts';
import { api, createTestApp } from '../../../test/helpers/create-test-app';
import { testEnv } from '../../../test/test-env';

describe('GET /api/v1/health (dépendances disponibles)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp(testEnv());
  });

  afterAll(async () => {
    await app.close();
  });

  it('renvoie 200 avec l’état de PostgreSQL et Redis', async () => {
    const response = await api(app).get('/api/v1/health').expect(200);
    const body = healthResponseSchema.parse(response.body);
    expect(body.status).toBe('ok');
    expect(body.checks).toEqual({ database: 'up', redis: 'up' });
    expect(response.headers['cache-control']).toBe('no-store');
  });

  it('génère un identifiant de requête ou propage celui fourni', async () => {
    const generated = await api(app).get('/api/v1/health');
    expect(generated.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);

    const propagated = await api(app).get('/api/v1/health').set('x-request-id', 'client-req-0001');
    expect(propagated.headers['x-request-id']).toBe('client-req-0001');
  });

  it('applique les en-têtes de sécurité', async () => {
    const response = await api(app).get('/api/v1/health');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['content-security-policy']).toBeDefined();
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('répond en problem+json pour une route inconnue', async () => {
    const response = await api(app)
      .get('/api/v1/inexistant')
      .set('x-request-id', 'client-req-0002')
      .expect(404);
    expect(response.headers['content-type']).toContain('application/problem+json');
    expect(problemDetailsSchema.parse(response.body)).toMatchObject({
      status: 404,
      code: 'NOT_FOUND',
      instance: '/api/v1/inexistant',
      requestId: 'client-req-0002',
    });
  });

  it('publie la documentation OpenAPI', async () => {
    const response = await api(app).get('/api/docs/openapi.json').expect(200);
    const spec = response.body as { info: { title: string }; paths: Record<string, unknown> };
    expect(spec.info.title).toBe('FinancePilot API');
    expect(spec.paths).toHaveProperty('/api/v1/health');
    await api(app).get('/api/docs').expect(200);
  });
});

describe('GET /api/v1/health (base de données indisponible)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp(
      testEnv({ DATABASE_URL: 'postgresql://nobody:nothing@127.0.0.1:1/absent?connect_timeout=1' }),
    );
  });

  afterAll(async () => {
    await app.close();
  });

  it('renvoie 503 et signale la dépendance en panne', async () => {
    const response = await api(app).get('/api/v1/health').expect(503);
    expect(response.body).toMatchObject({
      status: 'degraded',
      checks: { database: 'down', redis: 'up' },
    });
  });
});
