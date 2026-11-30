import { type INestApplication } from '@nestjs/common';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  api,
  browser,
  createTestApp,
  lastMail,
  mailCount,
  PASSWORD,
  resetState,
  signUp,
} from '../../../test/helpers/create-test-app';
import { testEnv } from '../../../test/test-env';
import { PrismaService } from '../../infra/prisma/prisma.service';

const EMAIL = 'amina@atlas.test';

describe('Authentification', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    app = await createTestApp(testEnv());
    prisma = app.get(PrismaService);
  });
  beforeEach(async () => {
    await resetState(app);
  });
  afterAll(async () => {
    await app.close();
  });

  describe('inscription', () => {
    it('crée le compte, hache le mot de passe en argon2id et envoie un email de confirmation', async () => {
      const response = await browser(app)
        .post('/api/v1/auth/register')
        .send({
          fullName: '[DEMO] Amina',
          email: ' Amina@Atlas.test ',
          password: PASSWORD,
          locale: 'ar',
        })
        .expect(202);
      expect(response.body).toEqual({ message: expect.any(String) });

      const user = await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } });
      expect(user.passwordHash).toMatch(/^\$argon2id\$/);
      expect(user.emailVerifiedAt).toBeNull();
      expect(user.locale).toBe('ar');

      const mail = await lastMail(app, EMAIL, 'email-verification');
      expect(mail.locale).toBe('ar');
      expect(mail.params.link).toMatch(/^http:\/\/localhost:3000\/ar\/verify-email#token=/);
      // Seule l'empreinte du jeton est stockée.
      const stored = await prisma.userToken.findFirstOrThrow({ where: { userId: user.id } });
      expect(stored.tokenHash).not.toContain(mail.token);
    });

    it('répond à l’identique pour une adresse déjà utilisée et prévient son titulaire', async () => {
      const first = await browser(app)
        .post('/api/v1/auth/register')
        .send({ fullName: '[DEMO] Amina', email: EMAIL, password: PASSWORD })
        .expect(202);
      const second = await browser(app)
        .post('/api/v1/auth/register')
        .send({ fullName: '[DEMO] Intrus', email: EMAIL, password: 'autre-mot-de-passe-2026' })
        .expect(202);
      expect(second.body).toEqual(first.body);
      expect(await prisma.user.count()).toBe(1);
      const mail = await lastMail(app, EMAIL, 'account-exists');
      expect(mail.params.link).toBe('http://localhost:3000/fr/forgot-password');
    });

    it('refuse un mot de passe trop court avec le détail du champ', async () => {
      const response = await browser(app)
        .post('/api/v1/auth/register')
        .send({ fullName: '[DEMO] Amina', email: EMAIL, password: 'court' })
        .expect(400);
      expect(response.body).toMatchObject({ code: 'VALIDATION_FAILED' });
      expect((response.body as { errors: { path: string }[] }).errors.map((e) => e.path)).toEqual([
        'password',
      ]);
    });
  });

  describe('vérification de l’email', () => {
    it('vérifie l’adresse une seule fois avec le jeton reçu', async () => {
      await browser(app)
        .post('/api/v1/auth/register')
        .send({ fullName: '[DEMO] Amina', email: EMAIL, password: PASSWORD })
        .expect(202);
      const { token } = await lastMail(app, EMAIL, 'email-verification');

      await browser(app).post('/api/v1/auth/verify-email').send({ token }).expect(204);
      const reuse = await browser(app)
        .post('/api/v1/auth/verify-email')
        .send({ token })
        .expect(400);
      expect(reuse.body).toMatchObject({ code: 'INVALID_OR_EXPIRED_TOKEN' });
      expect(
        (await prisma.user.findUniqueOrThrow({ where: { email: EMAIL } })).emailVerifiedAt,
      ).not.toBeNull();
    });

    it('refuse un jeton expiré', async () => {
      await browser(app)
        .post('/api/v1/auth/register')
        .send({ fullName: '[DEMO] Amina', email: EMAIL, password: PASSWORD })
        .expect(202);
      const { token } = await lastMail(app, EMAIL, 'email-verification');
      await prisma.userToken.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
      await browser(app).post('/api/v1/auth/verify-email').send({ token }).expect(400);
    });

    it('le renvoi invalide le lien précédent', async () => {
      const { client } = await signUp(app, EMAIL, { verify: false });
      const first = await lastMail(app, EMAIL, 'email-verification');
      await client.post('/api/v1/auth/verify-email/resend').expect(202);
      const second = await lastMail(app, EMAIL, 'email-verification');
      expect(second.token).not.toBe(first.token);
      await browser(app).post('/api/v1/auth/verify-email').send({ token: first.token }).expect(400);
      await browser(app)
        .post('/api/v1/auth/verify-email')
        .send({ token: second.token })
        .expect(204);
    });
  });

  describe('connexion et session', () => {
    it('pose un cookie de session HttpOnly SameSite=Lax et expose l’utilisateur courant', async () => {
      await signUp(app, EMAIL);
      const client = browser(app);
      const login = await client
        .post('/api/v1/auth/login')
        .send({ email: EMAIL, password: PASSWORD })
        .expect(200);
      const cookie = (login.headers['set-cookie'] as unknown as string[])[0] ?? '';
      expect(cookie).toMatch(/^fp_session=/);
      expect(cookie).toContain('HttpOnly');
      expect(cookie).toContain('SameSite=Lax');
      expect(cookie).toContain('Path=/');

      const me = await client.get('/api/v1/auth/me').expect(200);
      expect(me.body).toEqual({
        user: {
          id: expect.any(String),
          email: EMAIL,
          fullName: expect.any(String),
          locale: 'fr',
          emailVerified: true,
        },
        memberships: [],
      });
      // Seule l'empreinte du jeton de session est stockée.
      const token = /^fp_session=([^;]+)/.exec(cookie)?.[1] ?? '';
      const session = await prisma.session.findFirstOrThrow();
      expect(session.tokenHash).not.toBe(token);
    });

    it('renvoie la même erreur pour un mauvais mot de passe et un compte inconnu', async () => {
      await signUp(app, EMAIL);
      const wrongPassword = await browser(app)
        .post('/api/v1/auth/login')
        .send({ email: EMAIL, password: 'mauvais-mot-de-passe' })
        .expect(401);
      const unknown = await browser(app)
        .post('/api/v1/auth/login')
        .send({ email: 'inconnu@atlas.test', password: 'mauvais-mot-de-passe' })
        .expect(401);
      const strip = (body: unknown) => ({
        ...(body as object),
        instance: undefined,
        requestId: undefined,
      });
      expect(strip(wrongPassword.body)).toEqual(strip(unknown.body));
      expect(wrongPassword.body).toMatchObject({ code: 'INVALID_CREDENTIALS' });
    });

    it('exige une session sur les routes protégées', async () => {
      const response = await api(app).get('/api/v1/auth/me').expect(401);
      expect(response.body).toMatchObject({ code: 'UNAUTHENTICATED' });
      await api(app).get('/api/v1/auth/me').set('cookie', 'fp_session=jeton-invente').expect(401);
    });

    it('la déconnexion révoque la session côté serveur', async () => {
      const { client } = await signUp(app, EMAIL);
      const login = await browser(app)
        .post('/api/v1/auth/login')
        .send({ email: EMAIL, password: PASSWORD });
      const stolenCookie =
        (login.headers['set-cookie'] as unknown as string[])[0]?.split(';')[0] ?? '';

      await client.post('/api/v1/auth/logout').expect(204);
      await client.get('/api/v1/auth/me').expect(401);
      // L'autre session reste valide jusqu'à sa propre déconnexion.
      await api(app).get('/api/v1/auth/me').set('cookie', stolenCookie).expect(200);
    });

    it('refuse une session expirée ou révoquée', async () => {
      const { client } = await signUp(app, EMAIL);
      await prisma.session.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });
      await client.get('/api/v1/auth/me').expect(401);
    });

    it('prolonge une session à mi-vie et renouvelle le cookie', async () => {
      const { client } = await signUp(app, EMAIL);
      await prisma.session.updateMany({
        data: { expiresAt: new Date(Date.now() + 60 * 60 * 1000) },
      });
      const response = await client.get('/api/v1/auth/me').expect(200);
      expect(response.headers['set-cookie']).toBeDefined();
      const session = await prisma.session.findFirstOrThrow({ where: { revokedAt: null } });
      expect(session.expiresAt.getTime()).toBeGreaterThan(Date.now() + 13 * 24 * 60 * 60 * 1000);
    });
  });

  describe('mot de passe oublié', () => {
    it('répond à l’identique pour un compte inconnu, sans envoyer d’email', async () => {
      const response = await browser(app)
        .post('/api/v1/auth/password/forgot')
        .send({ email: 'inconnu@atlas.test' })
        .expect(202);
      expect(response.body).toEqual({ message: expect.any(String) });
      expect(await mailCount(app)).toBe(0);
    });

    it('réinitialise le mot de passe, déconnecte toutes les sessions et prévient l’utilisateur', async () => {
      const { client } = await signUp(app, EMAIL);
      await browser(app).post('/api/v1/auth/password/forgot').send({ email: EMAIL }).expect(202);
      const { token, params } = await lastMail(app, EMAIL, 'password-reset');
      expect(params.link).toMatch(/\/fr\/reset-password#token=/);

      const newPassword = 'nouveau-mot-de-passe-2026';
      await browser(app)
        .post('/api/v1/auth/password/reset')
        .send({ token, password: newPassword })
        .expect(204);
      await client.get('/api/v1/auth/me').expect(401);
      await browser(app)
        .post('/api/v1/auth/login')
        .send({ email: EMAIL, password: PASSWORD })
        .expect(401);
      await browser(app)
        .post('/api/v1/auth/login')
        .send({ email: EMAIL, password: newPassword })
        .expect(200);
      await browser(app)
        .post('/api/v1/auth/password/reset')
        .send({ token, password: newPassword })
        .expect(400);
      await lastMail(app, EMAIL, 'password-changed');
    });
  });

  describe('protection CSRF', () => {
    it('refuse une requête modifiante sans en-tête anti-CSRF', async () => {
      const response = await api(app)
        .post('/api/v1/auth/login')
        .send({ email: EMAIL, password: PASSWORD })
        .expect(403);
      expect(response.body).toMatchObject({ code: 'CSRF_CHECK_FAILED' });
    });

    it('refuse une origine étrangère et accepte celle du frontend', async () => {
      await signUp(app, EMAIL);
      await browser(app)
        .post('/api/v1/auth/login')
        .set('origin', 'https://site-malveillant.example')
        .send({ email: EMAIL, password: PASSWORD })
        .expect(403);
      await browser(app)
        .post('/api/v1/auth/login')
        .set('origin', 'http://localhost:3000')
        .send({ email: EMAIL, password: PASSWORD })
        .expect(200);
    });
  });

  it('journalise les connexions réussies et échouées, sans secret', async () => {
    await signUp(app, EMAIL);
    await browser(app)
      .post('/api/v1/auth/login')
      .send({ email: EMAIL, password: 'faux-mot-de-passe' })
      .expect(401);
    const actions = (await prisma.auditLog.findMany({ orderBy: { createdAt: 'asc' } })).map(
      (log) => log.action,
    );
    expect(actions).toEqual([
      'auth.registered',
      'auth.email_verified',
      'auth.login',
      'auth.login_failed',
    ]);
    const serialized = JSON.stringify(await prisma.auditLog.findMany());
    expect(serialized).not.toContain(PASSWORD);
  });
});

describe('Limitation de débit des endpoints d’authentification', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createTestApp(testEnv({ AUTH_RATE_LIMIT_MAX: '3' }));
    await resetState(app);
  });
  afterAll(async () => {
    await app.close();
  });

  it('bloque les tentatives de connexion au-delà de la limite', async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      await browser(app)
        .post('/api/v1/auth/login')
        .send({ email: EMAIL, password: 'x' })
        .expect(401);
    }
    const blocked = await browser(app)
      .post('/api/v1/auth/login')
      .send({ email: EMAIL, password: 'x' })
      .expect(429);
    expect(blocked.body).toMatchObject({ code: 'RATE_LIMITED' });
    // Les routes ordinaires ne sont pas concernées par cette limite.
    await api(app).get('/api/v1/health').expect(200);
  });
});
