import { type INestApplication } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  api,
  browser,
  createOrganization,
  createTestApp,
  resetState,
  signUp,
} from './helpers/create-test-app';
import { listRoutes, type RouteInfo } from './helpers/routes';
import { testEnv } from './test-env';

/**
 * Test matriciel d'isolation multi-tenant (ADR 0003).
 * Il parcourt TOUTES les routes enregistrées : une nouvelle route est couverte automatiquement,
 * et une route d'organisation sans permission déclarée fait échouer le test.
 */
describe('Isolation des organisations — toutes les routes', () => {
  let app: INestApplication;
  let routes: RouteInfo[];
  let orgA: string;
  let intruder: Awaited<ReturnType<typeof signUp>>['client'];
  let owner: Awaited<ReturnType<typeof signUp>>['client'];

  const orgRoutes = () => routes.filter((r) => r.path.includes(':orgId'));
  const urlFor = (route: RouteInfo, orgId: string) =>
    route.path.replace(':orgId', orgId).replace(/:[A-Za-z]+/g, () => randomUUID());

  beforeAll(async () => {
    app = await createTestApp(testEnv());
    await resetState(app);
    routes = listRoutes(app);
    ({ client: owner } = await signUp(app, 'owner@atlas.test'));
    orgA = await createOrganization(owner, '[DEMO] Atlas');
    // L'intrus est Owner de sa propre organisation : il a tous les droits, mais ailleurs.
    ({ client: intruder } = await signUp(app, 'intrus@rif.test'));
    await createOrganization(intruder, '[DEMO] Rif');
  });

  afterAll(async () => {
    await app.close();
  });

  it('découvre les routes d’organisation', () => {
    expect(orgRoutes().length).toBeGreaterThanOrEqual(10);
  });

  it('chaque route d’organisation déclare une permission et n’est pas publique', () => {
    const unprotected = orgRoutes().filter((r) => !r.permission || r.isPublic);
    expect(unprotected.map((r) => `${r.method} ${r.path}`)).toEqual([]);
  });

  it('les routes hors organisation sont connues et revues (liste explicite)', () => {
    const others = routes
      .filter((r) => !r.path.includes(':orgId'))
      .map((r) => `${r.isPublic ? 'public' : 'session'} ${r.method} ${r.path}`)
      .sort();
    expect(others).toEqual(
      [
        'public GET /api/v1/health',
        'public GET /api/v1/health/live',
        'public GET /api/v1/metrics',
        'public POST /api/v1/auth/login',
        'public POST /api/v1/auth/password/forgot',
        'public POST /api/v1/auth/password/reset',
        'public POST /api/v1/auth/register',
        'public POST /api/v1/auth/verify-email',
        'public POST /api/v1/invitations/decline',
        'public POST /api/v1/invitations/preview',
        'session GET /api/v1/auth/me',
        'session GET /api/v1/notifications',
        'session GET /api/v1/notifications/preferences',
        'session GET /api/v1/notifications/unread-count',
        'session POST /api/v1/notifications/:notificationId/read',
        'session POST /api/v1/notifications/read-all',
        'session PUT /api/v1/notifications/preferences',
        'session GET /api/v1/orgs',
        'session POST /api/v1/auth/logout',
        'session POST /api/v1/auth/verify-email/resend',
        'session POST /api/v1/invitations/accept',
        'session POST /api/v1/orgs',
      ].sort(),
    );
  });

  it('un membre d’une autre organisation reçoit 404 ORGANIZATION_NOT_FOUND sur chaque route', async () => {
    const failures: string[] = [];
    for (const route of orgRoutes()) {
      const response = await intruder[route.method.toLowerCase() as 'get'](
        urlFor(route, orgA),
      ).send({});
      if (
        response.status !== 404 ||
        (response.body as { code?: string }).code !== 'ORGANIZATION_NOT_FOUND'
      ) {
        failures.push(`${route.method} ${route.path} → ${response.status}`);
      }
    }
    expect(failures).toEqual([]);
  });

  it('un identifiant d’organisation inexistant ou mal formé donne aussi 404', async () => {
    for (const orgId of [randomUUID(), 'pas-un-uuid']) {
      await owner.get(`/api/v1/orgs/${orgId}`).expect(404);
    }
  });

  it('un visiteur non connecté reçoit 401 sur chaque route d’organisation', async () => {
    const failures: string[] = [];
    for (const route of orgRoutes()) {
      const response = await api(app)
        [route.method.toLowerCase() as 'get'](urlFor(route, orgA))
        .set('x-fp-csrf', '1')
        .send({});
      if (response.status !== 401)
        failures.push(`${route.method} ${route.path} → ${response.status}`);
    }
    expect(failures).toEqual([]);
  });

  it('le membre légitime atteint bien les routes de lecture (contrôle du test lui-même)', async () => {
    for (const route of orgRoutes().filter(
      (r) => r.method === 'GET' && !/:(?!orgId)/.test(r.path),
    )) {
      const response = await owner.get(urlFor(route, orgA));
      expect(response.status, `${route.method} ${route.path}`).toBe(200);
    }
    expect(browser).toBeDefined();
  });
});
