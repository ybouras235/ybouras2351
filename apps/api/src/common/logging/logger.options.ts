import { RequestMethod } from '@nestjs/common';
import { type Params } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';
import { type IncomingMessage } from 'node:http';
import { type Env } from '../../config/env.schema';

const REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{8,128}$/;

/**
 * Logs JSON structurés (pino) avec identifiant de requête corrélé.
 * Les en-têtes sensibles sont masqués ; les montants et données personnelles ne doivent jamais
 * être journalisés en clair par le code applicatif.
 */
export function loggerOptions(env: Env): Params {
  return {
    // Syntaxe path-to-regexp v8 (Express 5) : toutes les routes.
    forRoutes: [{ path: '{*path}', method: RequestMethod.ALL }],
    pinoHttp: {
      level: env.LOG_LEVEL,
      genReqId: (req: IncomingMessage, res) => {
        const incoming = req.headers['x-request-id'];
        const id =
          typeof incoming === 'string' && REQUEST_ID_PATTERN.test(incoming)
            ? incoming
            : randomUUID();
        res.setHeader('x-request-id', id);
        return id;
      },
      customProps: () => ({ service: 'financepilot-api' }),
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'res.headers["set-cookie"]',
          '*.password',
          '*.passwordHash',
          '*.token',
        ],
        censor: '[masqué]',
      },
      serializers: {
        req: (req: { id: string; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          url: req.url,
        }),
      },
      ...(env.NODE_ENV === 'development'
        ? { transport: { target: 'pino-pretty', options: { singleLine: true } } }
        : {}),
    },
  };
}
