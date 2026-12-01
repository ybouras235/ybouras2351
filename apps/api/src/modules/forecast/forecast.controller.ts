import { Controller, Get, Query } from '@nestjs/common';
import { type ForecastDto, forecastQuerySchema, Permission } from '@financepilot/contracts';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  CurrentMembership,
  type CurrentMembershipContext,
  RequirePermission,
} from '../../common/auth/decorators';
import { ZodPipe } from '../../common/validation/zod.pipe';
import { ForecastService } from './forecast.service';

@ApiTags('Trésorerie')
@Controller({ path: 'orgs/:orgId/cash-forecast', version: '1' })
export class ForecastController {
  constructor(private readonly forecast: ForecastService) {}

  @Get()
  @RequirePermission(Permission.ACCOUNTS_READ)
  @ApiOperation({
    summary: 'Prévision de trésorerie à 30, 60, 90 jours ou à une date, en trois scénarios',
  })
  get(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Query(new ZodPipe(forecastQuerySchema)) query: z.output<typeof forecastQuerySchema>,
  ): Promise<ForecastDto> {
    return this.forecast.forecast(membership.organizationId, query);
  }
}
