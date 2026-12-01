import { type INestApplication } from '@nestjs/common';
import { hasPermission, type Permission, Role } from '@financepilot/contracts';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  createOrganization,
  createTestApp,
  lastMail,
  resetState,
  signUp,
} from './helpers/create-test-app';
import { listRoutes, type RouteInfo } from './helpers/routes';
import { testEnv } from './test-env';

type Client = Awaited<ReturnType<typeof signUp>>['client'];

/**
 * Test matriciel des permissions (CDC §2.2, §13.1) : pour chaque rôle et CHAQUE route
 * d'organisation, découverte automatiquement, le serveur refuse (403) ce que la matrice des rôles
 * n'accorde pas, et laisse passer le reste (le code de retour peut alors être 2xx, 400 ou 404 :
 * identifiants fictifs, corps vide). Une nouvelle route est couverte sans écrire de test.
 */
describe('Permissions par rôle — toutes les routes', () => {
  let app: INestApplication;
  let routes: RouteInfo[];
  let orgId: string;
  const members = new Map<Role, Client>();

  const urlFor = (route: RouteInfo) =>
    route.path.replace(':orgId', orgId).replace(/:[A-Za-z]+/g, () => randomUUID());

  beforeAll(async () => {
    app = await createTestApp(testEnv());
    await resetState(app);
    // « Quitter l'organisation » retirerait le membre du test : vérifié à part, en dernier.
    routes = listRoutes(app).filter((r) => r.path.includes(':orgId') && !r.path.endsWith('/leave'));
    const { client: owner } = await signUp(app, 'owner@atlas.test');
    orgId = await createOrganization(owner, '[DEMO] Atlas');
    members.set(Role.OWNER, owner);
    for (const role of [
      Role.ADMIN,
      Role.FINANCE_MANAGER,
      Role.ACCOUNTANT,
      Role.ANALYST,
      Role.VIEWER,
    ]) {
      const email = `${role.toLowerCase()}@atlas.test`;
      await owner.post(`/api/v1/orgs/${orgId}/invitations`).send({ email, role }).expect(201);
      const { token } = await lastMail(app, email, 'invitation');
      const { client } = await signUp(app, email, { verify: false });
      await client.post('/api/v1/invitations/accept').send({ token }).expect(200);
      members.set(role, client);
    }
  }, 60_000);

  afterAll(async () => {
    await app.close();
  });

  it.each([Role.VIEWER, Role.ANALYST, Role.ACCOUNTANT, Role.FINANCE_MANAGER, Role.ADMIN])(
    '%s : 403 exactement sur les routes que son rôle n’autorise pas',
    async (role) => {
      const client = members.get(role);
      if (!client) throw new Error('membre manquant');
      const failures: string[] = [];
      let denied = 0;
      for (const route of routes) {
        const allowed = hasPermission(role, route.permission as Permission);
        const response = await client[route.method.toLowerCase() as 'get'](urlFor(route)).send({});
        if (!allowed) denied++;
        if (allowed === (response.status === 403)) {
          failures.push(
            `${route.method} ${route.path} (${String(route.permission)}) → ${String(response.status)}`,
          );
        }
      }
      expect(failures).toEqual([]);
      if (role === Role.VIEWER) expect(denied).toBeGreaterThan(30);
    },
    60_000,
  );

  it('quitter l’organisation est permis à chaque membre (sauf le dernier propriétaire)', async () => {
    for (const role of [Role.VIEWER, Role.ANALYST]) {
      await members.get(role)?.post(`/api/v1/orgs/${orgId}/leave`).send({}).expect(204);
      await members.get(role)?.get(`/api/v1/orgs/${orgId}`).expect(404);
    }
  });
});
