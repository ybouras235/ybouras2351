import { type DynamicModule, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { LoggerModule } from 'nestjs-pino';
import { ProblemDetailsFilter } from './common/filters/problem-details.filter';
import { loggerOptions } from './common/logging/logger.options';
import { AppConfigModule } from './config/config.module';
import { type Env } from './config/env.schema';
import { PrismaModule } from './infra/prisma/prisma.module';
import { QueueModule } from './infra/queue/queue.module';
import { RedisModule } from './infra/redis/redis.module';
import { HealthModule } from './modules/health/health.module';

/**
 * Module racine du serveur HTTP. Les modules métier (Auth, Organizations, Transactions…)
 * s'ajoutent ici sprint par sprint, chacun restant indépendant (monolithe modulaire).
 */
@Module({})
export class AppModule {
  static forRoot(env: Env): DynamicModule {
    return {
      module: AppModule,
      imports: [
        AppConfigModule.forRoot(env),
        LoggerModule.forRoot(loggerOptions(env)),
        ThrottlerModule.forRoot({
          // Stockage en mémoire au Sprint 0 ; stockage Redis partagé au Sprint 1 (endpoints d'auth).
          throttlers: [{ ttl: env.RATE_LIMIT_TTL_SECONDS * 1_000, limit: env.RATE_LIMIT_MAX }],
        }),
        PrismaModule,
        RedisModule,
        QueueModule.producer(),
        HealthModule,
      ],
      providers: [
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_FILTER, useClass: ProblemDetailsFilter },
      ],
    };
  }
}
