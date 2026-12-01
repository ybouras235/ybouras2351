import { type MiddlewareConsumer, Module, type NestModule } from '@nestjs/common';
import { type NextFunction, type Request, type Response } from 'express';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';

@Module({ controllers: [MetricsController], providers: [MetricsService] })
export class MetricsModule implements NestModule {
  constructor(private readonly metrics: MetricsService) {}

  configure(consumer: MiddlewareConsumer): void {
    consumer
      .apply((req: Request, res: Response, next: NextFunction) => {
        const end = this.metrics.httpDuration.startTimer({ method: req.method });
        res.on('finish', () => {
          // Modèle de route (ex. /api/v1/orgs/:orgId/transactions), jamais l'URL réelle.
          const route = (req.route as { path?: string } | undefined)?.path;
          end({
            route: route ? `${req.baseUrl}${route}` : 'unmatched',
            status: String(res.statusCode),
          });
        });
        next();
      })
      .forRoutes('*');
  }
}
