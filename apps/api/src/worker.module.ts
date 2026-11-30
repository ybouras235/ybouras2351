import { type DynamicModule, Module } from '@nestjs/common';
import { LoggerModule } from 'nestjs-pino';
import { loggerOptions } from './common/logging/logger.options';
import { AppConfigModule } from './config/config.module';
import { type Env } from './config/env.schema';
import { PrismaModule } from './infra/prisma/prisma.module';
import { QueueModule } from './infra/queue/queue.module';
import { RedisModule } from './infra/redis/redis.module';

/** Module racine du worker : mêmes briques que l'API, sans HTTP, avec les consommateurs de files. */
@Module({})
export class WorkerModule {
  static forRoot(env: Env): DynamicModule {
    return {
      module: WorkerModule,
      imports: [
        AppConfigModule.forRoot(env),
        LoggerModule.forRoot(loggerOptions(env)),
        PrismaModule,
        RedisModule,
        QueueModule.worker(),
      ],
    };
  }
}
