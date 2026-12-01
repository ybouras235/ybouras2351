import { Controller, Get, Query } from '@nestjs/common';
import { type DashboardDto, dashboardQuerySchema, Permission } from '@financepilot/contracts';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  CurrentMembership,
  type CurrentMembershipContext,
  RequirePermission,
} from '../../common/auth/decorators';
import { ZodPipe } from '../../common/validation/zod.pipe';
import { DashboardService } from './dashboard.service';

@ApiTags('Tableau de bord')
@Controller({ path: 'orgs/:orgId/dashboard', version: '1' })
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get()
  @RequirePermission(Permission.REPORTS_READ)
  @ApiOperation({
    summary:
      'Indicateurs, séries et ventilations de la période (définitions : docs/kpi-definitions.md)',
  })
  get(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Query(new ZodPipe(dashboardQuerySchema)) query: z.output<typeof dashboardQuerySchema>,
  ): Promise<DashboardDto> {
    return this.dashboard.get(membership.organizationId, query);
  }
}
