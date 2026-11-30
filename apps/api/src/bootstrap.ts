import { type INestApplication, VersioningType } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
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

  const document = SwaggerModule.createDocument(
    app,
    new DocumentBuilder()
      .setTitle('FinancePilot API')
      .setDescription(
        'API REST de FinancePilot. Montants transportés en chaînes décimales ; ' +
          'erreurs au format application/problem+json (RFC 9457).',
      )
      .setVersion(appVersion())
      .build(),
  );
  SwaggerModule.setup(DOCS_PATH, app, document, { jsonDocumentUrl: `${DOCS_PATH}/openapi.json` });

  app.enableShutdownHooks();
}
