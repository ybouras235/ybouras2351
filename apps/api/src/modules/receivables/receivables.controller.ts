import { Controller, Get, Query } from '@nestjs/common';
import { type AgedBalanceDto, outstandingQuerySchema, Permission } from '@financepilot/contracts';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  CurrentMembership,
  type CurrentMembershipContext,
  RequirePermission,
} from '../../common/auth/decorators';
import { ZodPipe } from '../../common/validation/zod.pipe';
import { ReceivablesService } from './receivables.service';

@ApiTags('Créances et dettes')
@Controller({ path: 'orgs/:orgId/aged-balance', version: '1' })
export class ReceivablesController {
  constructor(private readonly receivables: ReceivablesService) {}

  @Get()
  @RequirePermission(Permission.DOCUMENTS_READ)
  @ApiOperation({
    summary:
      'Balance âgée et échéancier des créances (INVOICE) ou des dettes fournisseurs (BILL), à ce jour',
  })
  get(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Query(new ZodPipe(outstandingQuerySchema)) query: z.output<typeof outstandingQuerySchema>,
  ): Promise<AgedBalanceDto> {
    return this.receivables.agedBalance(membership.organizationId, query.kind);
  }
}
