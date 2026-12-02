import { BullModule } from '@nestjs/bullmq';
import { type DynamicModule, Module } from '@nestjs/common';
import { APP_CONFIG } from '../../config/config.module';
import { type Env } from '../../config/env.schema';
import { redisOptionsFromUrl } from '../redis/redis-options';
import { QueueName } from './queues';
import { MailProcessor } from '../../modules/mail/mail.processor';
import { SystemProcessor } from './system.processor';

/**
 * Files de traitement asynchrone (BullMQ).
 * - `QueueModule.producer()` : côté API, permet uniquement d'ajouter des jobs ;
 * - `QueueModule.worker()`   : côté worker, enregistre en plus les consommateurs.
 */
@Module({})
export class QueueModule {
  static producer(): DynamicModule {
    return QueueModule.build([]);
  }

  static worker(): DynamicModule {
    return QueueModule.build([SystemProcessor, MailProcessor]);
  }

  private static build(processors: DynamicModule['providers']): DynamicModule {
    const queues = BullModule.registerQueue(
      { name: QueueName.SYSTEM },
      { name: QueueName.MAIL },
      { name: QueueName.SCHEDULED },
    );
    return {
      module: QueueModule,
      global: true,
      imports: [
        BullModule.forRootAsync({
          inject: [APP_CONFIG],
          useFactory: (config: Env) => ({
            connection: { ...redisOptionsFromUrl(config.REDIS_URL), maxRetriesPerRequest: null },
            defaultJobOptions: {
              attempts: 3,
              backoff: { type: 'exponential', delay: 1_000 },
              removeOnComplete: { age: 24 * 3600, count: 1_000 },
              removeOnFail: { age: 7 * 24 * 3600 },
            },
          }),
        }),
        queues,
      ],
      providers: processors ?? [],
      exports: [queues],
    };
  }
}
