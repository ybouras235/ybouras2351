import { ThrottlerStorageRedisService } from '@nest-lab/throttler-storage-redis';
import { type DynamicModule, Logger, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { Redis } from 'ioredis';
import { LoggerModule } from 'nestjs-pino';
import { CsrfGuard } from './common/auth/csrf.guard';
import { AUTH_RATE_LIMITED } from './common/auth/decorators';
import { OrgAccessGuard } from './common/auth/org-access.guard';
import { PermissionGuard } from './common/auth/permission.guard';
import { SessionAuthGuard } from './common/auth/session-auth.guard';
import { ProblemDetailsFilter } from './common/filters/problem-details.filter';
import { loggerOptions } from './common/logging/logger.options';
import { APP_CONFIG, AppConfigModule } from './config/config.module';
import { type Env } from './config/env.schema';
import { PrismaModule } from './infra/prisma/prisma.module';
import { QueueModule } from './infra/queue/queue.module';
import { redisOptionsFromUrl } from './infra/redis/redis-options';
import { RedisModule } from './infra/redis/redis.module';
import { AccountsModule } from './modules/accounts/accounts.module';
import { AuditModule } from './modules/audit/audit.module';
import { AuthModule } from './modules/auth/auth.module';
import { BudgetsModule } from './modules/budgets/budgets.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { CounterpartiesModule } from './modules/counterparties/counterparties.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { DocumentsModule } from './modules/documents/documents.module';
import { ExportsModule } from './modules/exports/exports.module';
import { ForecastModule } from './modules/forecast/forecast.module';
import { ImportsModule } from './modules/imports/imports.module';
import { ExchangeRatesModule } from './modules/exchange-rates/exchange-rates.module';
import { HealthModule } from './modules/health/health.module';
import { MetricsModule } from './modules/metrics/metrics.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OrganizationDataModule } from './modules/organization-data/organization-data.module';
import { ReceivablesModule } from './modules/receivables/receivables.module';
import { ReportsModule } from './modules/reports/reports.module';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { TransactionsModule } from './modules/transactions/transactions.module';

/**
 * Module racine du serveur HTTP (monolithe modulaire : un module par domaine métier).
 *
 * Gardes globaux, dans l'ordre d'exécution :
 * 1. ThrottlerGuard    — limitation de débit (Redis), renforcée sur les routes @AuthRateLimit()
 * 2. CsrfGuard         — en-tête anti-CSRF et origine sur les méthodes non sûres
 * 3. SessionAuthGuard  — session obligatoire sauf @Public()
 * 4. OrgAccessGuard    — appartenance à l'organisation :orgId (404 sinon)
 * 5. PermissionGuard   — permission @RequirePermission() du rôle
 */
@Module({})
export class AppModule {
  static forRoot(env: Env): DynamicModule {
    return {
      module: AppModule,
      imports: [
        AppConfigModule.forRoot(env),
        LoggerModule.forRoot(loggerOptions(env)),
        ThrottlerModule.forRootAsync({
          inject: [APP_CONFIG],
          useFactory: (config: Env) => ({
            throttlers: [
              {
                name: 'default',
                ttl: config.RATE_LIMIT_TTL_SECONDS * 1_000,
                limit: config.RATE_LIMIT_MAX,
              },
              {
                name: 'auth',
                ttl: config.AUTH_RATE_LIMIT_TTL_SECONDS * 1_000,
                limit: config.AUTH_RATE_LIMIT_MAX,
                skipIf: (context) =>
                  Reflect.getMetadata(AUTH_RATE_LIMITED, context.getHandler()) !== true,
              },
            ],
            storage: new ThrottlerStorageRedisService(throttlerRedis(config.REDIS_URL)),
          }),
        }),
        PrismaModule,
        RedisModule,
        QueueModule.producer(),
        AuditModule,
        AuthModule,
        OrganizationsModule,
        AccountsModule,
        CategoriesModule,
        ExchangeRatesModule,
        TransactionsModule,
        CounterpartiesModule,
        DocumentsModule,
        DashboardModule,
        ImportsModule,
        ExportsModule,
        ReceivablesModule,
        BudgetsModule,
        ForecastModule,
        ReportsModule,
        HealthModule,
        MetricsModule,
        NotificationsModule,
        OrganizationDataModule,
      ],
      providers: [
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_GUARD, useClass: CsrfGuard },
        { provide: APP_GUARD, useClass: SessionAuthGuard },
        { provide: APP_GUARD, useClass: OrgAccessGuard },
        { provide: APP_GUARD, useClass: PermissionGuard },
        { provide: APP_FILTER, useClass: ProblemDetailsFilter },
      ],
    };
  }
}

/**
 * Connexion Redis de la limitation de débit, avec gestionnaire d'erreur : sans lui, une coupure
 * de Redis produirait des « Unhandled error event » au lieu d'un avertissement journalisé.
 */
function throttlerRedis(url: string): Redis {
  const logger = new Logger('ThrottlerRedis');
  const client = new Redis({ ...redisOptionsFromUrl(url), maxRetriesPerRequest: 1 });
  client.on('error', (error: Error) => {
    logger.warn(`Connexion Redis indisponible : ${error.message}`);
  });
  return client;
}
