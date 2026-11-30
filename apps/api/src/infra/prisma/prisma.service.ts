import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { APP_CONFIG } from '../../config/config.module';
import { type Env } from '../../config/env.schema';

/**
 * Client Prisma partagé. La connexion est paresseuse : l'API démarre même si la base est
 * momentanément indisponible, et l'endpoint de santé le signale (503).
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(@Inject(APP_CONFIG) config: Env) {
    super({ datasources: { db: { url: config.DATABASE_URL } } });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
