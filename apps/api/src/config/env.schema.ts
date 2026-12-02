import { z } from 'zod';

const LOG_LEVELS = ['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'] as const;

/**
 * Schéma des variables d'environnement. L'application refuse de démarrer si la configuration
 * est invalide : aucune valeur par défaut n'est fournie pour les secrets et les connexions.
 */
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    LOG_LEVEL: z.enum(LOG_LEVELS).default('info'),
    API_PORT: z.coerce.number().int().min(1).max(65_535).default(3001),
    WEB_ORIGIN: z.url().default('http://localhost:3000'),
    DATABASE_URL: z
      .string({ error: 'DATABASE_URL est obligatoire' })
      .regex(/^postgres(ql)?:\/\//, 'DATABASE_URL doit être une URL postgresql://'),
    REDIS_URL: z
      .string({ error: 'REDIS_URL est obligatoire' })
      .regex(/^rediss?:\/\//, 'REDIS_URL doit être une URL redis:// ou rediss://'),
    SESSION_SECRET: z
      .string({ error: 'SESSION_SECRET est obligatoire' })
      .min(32, 'SESSION_SECRET doit contenir au moins 32 caractères'),
    RATE_LIMIT_TTL_SECONDS: z.coerce.number().int().positive().default(60),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
    /** Limite dédiée aux endpoints sensibles (connexion, inscription, mot de passe oublié…). */
    AUTH_RATE_LIMIT_TTL_SECONDS: z.coerce.number().int().positive().default(900),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(10),
    /** Durée de vie d'une session (prolongée à l'usage). */
    SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(14),
    /** Délai entre la demande de suppression d'une organisation et l'effacement définitif. */
    ORG_DELETION_GRACE_DAYS: z.coerce.number().int().min(1).max(90).default(30),
    /**
     * Valeur Express « trust proxy » : proxys de confiance pour déterminer l'IP réelle du client
     * (limitation de débit, audit). Par défaut : loopback (frontend Next.js sur la même machine).
     */
    TRUST_PROXY: z.string().default('loopback'),
    SMTP_HOST: z.string({ error: 'SMTP_HOST est obligatoire' }).min(1),
    SMTP_PORT: z.coerce.number().int().min(1).max(65_535).default(1025),
    SMTP_SECURE: z
      .enum(['true', 'false'])
      .default('false')
      .transform((value) => value === 'true'),
    SMTP_USER: z.string().optional(),
    SMTP_PASSWORD: z.string().optional(),
    SMTP_FROM: z.string({ error: 'SMTP_FROM est obligatoire' }).min(3),
    /**
     * Chromium utilisé pour générer les rapports PDF. Par défaut, celui installé avec Playwright
     * (PLAYWRIGHT_BROWSERS_PATH). L'image de production doit fournir Chromium et des polices
     * couvrant l'arabe (ADR 0009).
     */
    PDF_CHROMIUM_PATH: z.string().min(1).optional(),
    /** Jeton du point de collecte Prometheus (/api/v1/metrics) ; sans jeton, il est désactivé. */
    METRICS_TOKEN: z
      .string()
      .min(24, { error: 'METRICS_TOKEN : 24 caractères au moins' })
      .optional(),
    /** Documentation OpenAPI (/api/docs) : activée par défaut, sauf en production. */
    API_DOCS_ENABLED: z
      .enum(['true', 'false'])
      .optional()
      .transform((v) => (v === undefined ? undefined : v === 'true')),
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV === 'production' && env.SESSION_SECRET.startsWith('dev-only')) {
      ctx.addIssue({
        code: 'custom',
        path: ['SESSION_SECRET'],
        message: 'SESSION_SECRET de développement interdit en production',
      });
    }
  });

export type Env = z.infer<typeof envSchema>;

export class ConfigValidationError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Configuration invalide :\n${issues.map((issue) => `  - ${issue}`).join('\n')}`);
    this.name = 'ConfigValidationError';
  }
}

/** Valide un objet d'environnement brut et renvoie une configuration typée. */
export function validateEnv(raw: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    throw new ConfigValidationError(
      result.error.issues.map(
        (issue) => `${issue.path.join('.') || '(racine)'} : ${issue.message}`,
      ),
    );
  }
  return result.data;
}
