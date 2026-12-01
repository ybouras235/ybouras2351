import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { type HealthResponse, healthResponseSchema } from '@financepilot/contracts';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { type Response } from 'express';
import { Public } from '../../common/auth/decorators';
import { zodToOpenApi } from '../../common/openapi/zod-to-openapi';
import { HealthService } from './health.service';

@ApiTags('Santé')
@Public()
@SkipThrottle()
@Controller({ path: 'health', version: '1' })
export class HealthController {
  constructor(private readonly health: HealthService) {}

  /** Vivacité : le processus répond (sans dépendances). Pour redémarrer un conteneur bloqué. */
  @Get('live')
  @ApiOperation({ summary: 'Vivacité du processus (sans vérifier les dépendances)' })
  live(@Res({ passthrough: true }) res: Response): { status: 'ok' } {
    res.setHeader('cache-control', 'no-store');
    return { status: 'ok' };
  }

  /** Disponibilité : PostgreSQL et Redis répondent. Pour router du trafic vers l'instance. */
  @Get()
  @ApiOperation({ summary: 'État de l’API et de ses dépendances (PostgreSQL, Redis)' })
  @ApiOkResponse({
    description: 'Toutes les dépendances répondent',
    schema: zodToOpenApi(healthResponseSchema),
  })
  @ApiServiceUnavailableResponse({ description: 'Au moins une dépendance est indisponible' })
  async get(@Res({ passthrough: true }) res: Response): Promise<HealthResponse> {
    const result = await this.health.check();
    res.status(result.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    res.setHeader('cache-control', 'no-store');
    return result;
  }
}
