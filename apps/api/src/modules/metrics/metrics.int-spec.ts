import { type INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, createTestApp } from '../../../test/helpers/create-test-app';
import { testEnv } from '../../../test/test-env';

const TOKEN = 'metrics-token-de-test-0123456789';

describe('Monitoring : vivacité et métriques Prometheus', () => {
  let app: INestApplication;
  let disabled: INestApplication;

  beforeAll(async () => {
    app = await createTestApp(testEnv({ METRICS_TOKEN: TOKEN }));
    disabled = await createTestApp(testEnv());
  });
  afterAll(async () => {
    await app.close();
    await disabled.close();
  });

  it('la vivacité répond sans dépendre de la base', async () => {
    const response = await api(app).get('/api/v1/health/live').expect(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('les métriques exigent le jeton, et sont désactivées sans jeton configuré', async () => {
    await api(disabled).get('/api/v1/metrics').set('authorization', `Bearer ${TOKEN}`).expect(404);
    await api(app).get('/api/v1/metrics').expect(401);
    await api(app)
      .get('/api/v1/metrics')
      .set('authorization', 'Bearer mauvais-jeton-de-meme-longueur-00')
      .expect(401);
  });

  it('expose la durée des requêtes par modèle de route et la profondeur des files', async () => {
    await api(app).get('/api/v1/health').expect(200);
    await api(app)
      .get('/api/v1/orgs/0190a6b0-0000-7000-8000-000000000001/transactions')
      .expect(401);
    const response = await api(app)
      .get('/api/v1/metrics')
      .set('authorization', `Bearer ${TOKEN}`)
      .expect(200);
    expect(response.headers['content-type']).toContain('text/plain');
    expect(response.text).toContain('method="GET",route="/api/v1/health",status="200"');
    expect(response.text).toContain('route="/api/v1/orgs/:orgId/transactions",status="401"');
    // Modèle de route : jamais l'identifiant réel de l'organisation.
    expect(response.text).not.toContain('0190a6b0-0000-7000-8000-000000000001');
    expect(response.text).toMatch(/queue_jobs\{queue="mail",state="waiting"/);
    expect(response.text).toContain('process_resident_memory_bytes');
  });
});
