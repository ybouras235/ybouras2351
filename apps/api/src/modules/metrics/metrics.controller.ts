import { Controller, Get, Headers, HttpStatus, Inject, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { type Response } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { Public } from '../../common/auth/decorators';
import { AppException } from '../../common/errors/app-exception';
import { APP_CONFIG } from '../../config/config.module';
import { type Env } from '../../config/env.schema';
import { MetricsService } from './metrics.service';

/**
 * Point de collecte Prometheus. Désactivé (404) sans METRICS_TOKEN ; sinon, il exige
 * « Authorization: Bearer <METRICS_TOKEN> » (comparaison à temps constant).
 */
@ApiExcludeController()
@Public()
@SkipThrottle()
@Controller({ path: 'metrics', version: '1' })
export class MetricsController {
  constructor(
    private readonly metrics: MetricsService,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  @Get()
  async get(
    @Headers('authorization') authorization: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const token = this.config.METRICS_TOKEN;
    if (!token) throw new AppException('NOT_FOUND', 'Ressource introuvable', HttpStatus.NOT_FOUND);
    const expected = Buffer.from(`Bearer ${token}`);
    const received = Buffer.from(authorization ?? '');
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
      throw new AppException(
        'UNAUTHENTICATED',
        'Jeton de métriques invalide',
        HttpStatus.UNAUTHORIZED,
      );
    }
    res.setHeader('Content-Type', this.metrics.registry.contentType);
    res.setHeader('Cache-Control', 'no-store');
    res.send(await this.metrics.registry.metrics());
  }
}
