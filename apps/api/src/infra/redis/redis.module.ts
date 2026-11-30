import { Global, Inject, Logger, Module, type OnModuleDestroy } from '@nestjs/common';
import { Redis } from 'ioredis';
import { APP_CONFIG } from '../../config/config.module';
import { type Env } from '../../config/env.schema';
import { redisOptionsFromUrl } from './redis-options';

/** Jeton d'injection du client Redis applicatif (hors BullMQ, qui gère ses propres connexions). */
export const REDIS_CLIENT = Symbol('REDIS_CLIENT');

@Global()
@Module({
  providers: [
    {
      provide: REDIS_CLIENT,
      inject: [APP_CONFIG],
      useFactory: (config: Env): Redis => {
        const logger = new Logger('Redis');
        const client = new Redis({
          ...redisOptionsFromUrl(config.REDIS_URL),
          lazyConnect: false,
          maxRetriesPerRequest: 1,
          connectTimeout: 2_000,
        });
        client.on('error', (error: Error) => {
          logger.warn(`Connexion Redis indisponible : ${error.message}`);
        });
        return client;
      },
    },
  ],
  exports: [REDIS_CLIENT],
})
export class RedisModule implements OnModuleDestroy {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  onModuleDestroy(): void {
    this.redis.disconnect();
  }
}
