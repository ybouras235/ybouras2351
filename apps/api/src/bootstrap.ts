import { type INestApplication, VersioningType } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import { type Express, type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { RequestContext } from './common/context/request-context';
import { appVersion } from './config/app-version';
import { type Env } from './config/env.schema';

export const API_PREFIX = 'api';
export const DOCS_PATH = `${API_PREFIX}/docs`;

/**
 * Configuration HTTP commune au serveur et aux tests d'intégration :
 * préfixe et versioning d'URL (/api/v1), en-têtes de sécurité, CORS (hors production),
 * documentation OpenAPI et arrêt propre.
 */
export function configureApp(app: INestApplication, env: Env): void {
  const express = app.getHttpAdapter().getInstance() as Express;
  // IP réelle du client derrière le frontend / répartiteur (limitation de débit, audit).
  express.set('trust proxy', parseTrustProxy(env.TRUST_PROXY));

  app.use(cookieParser());
  app.use((req: Request, _res: Response, next: NextFunction) => {
    RequestContext.run(req, next);
  });

  app.setGlobalPrefix(API_PREFIX);
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.use(
    helmet({
      // Swagger UI a besoin de styles et d'images inline ; le reste de l'API ne sert que du JSON.
      contentSecurityPolicy: {
        directives: {
          'img-src': ["'self'", 'data:'],
          'style-src': ["'self'", "'unsafe-inline'"],
        },
      },
    }),
  );

  // En production, le frontend appelle l'API via un rewrite de même origine : pas de CORS.
  if (env.NODE_ENV !== 'production') {
    app.enableCors({ origin: env.WEB_ORIGIN, credentials: true });
  }

  // En production, la documentation n'est exposée que sur demande explicite (API_DOCS_ENABLED=true).
  if (env.API_DOCS_ENABLED ?? env.NODE_ENV !== 'production') setupDocs(app, env);

  app.enableShutdownHooks();
}

function setupDocs(app: INestApplication, env: Env): void {
  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('FinancePilot API')
      .setDescription(
        'API REST de FinancePilot. Montants transportés en chaînes décimales ; ' +
          'erreurs au format application/problem+json (RFC 9457).',
      )
      .setVersion(appVersion())
      .addCookieAuth(env.NODE_ENV === 'production' ? '__Host-fp_session' : 'fp_session')
      .addApiKey({ type: 'apiKey', in: 'header', name: 'x-fp-csrf' }, 'csrf')
      .build(),
  );
  SwaggerModule.setup(DOCS_PATH, app, document, { jsonDocumentUrl: `${DOCS_PATH}/openapi.json` });
}

function parseTrustProxy(value: string): boolean | number | string {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^\d+$/.test(value)) return Number(value);
  return value;
}
