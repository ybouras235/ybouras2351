import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  createFinancialAccountSchema,
  type FinancialAccountDto,
  Permission,
  type TreasurySummaryDto,
  updateFinancialAccountSchema,
} from '@financepilot/contracts';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  type AuthenticatedUser,
  CurrentMembership,
  type CurrentMembershipContext,
  CurrentUser,
  RequirePermission,
} from '../../common/auth/decorators';
import { zodToOpenApi } from '../../common/openapi/zod-to-openapi';
import { ZodPipe } from '../../common/validation/zod.pipe';
import { AccountsService } from './accounts.service';

@ApiTags('Comptes financiers')
@Controller({ path: 'orgs/:orgId/accounts', version: '1' })
export class AccountsController {
  constructor(private readonly accounts: AccountsService) {}

  @Get()
  @RequirePermission(Permission.ACCOUNTS_READ)
  @ApiOperation({ summary: 'Comptes financiers (actifs puis inactifs)' })
  list(@CurrentMembership() membership: CurrentMembershipContext): Promise<FinancialAccountDto[]> {
    return this.accounts.list(membership.organizationId);
  }

  @Get('summary')
  @RequirePermission(Permission.ACCOUNTS_READ)
  @ApiOperation({
    summary: 'Trésorerie disponible en devise de base (devises sans taux signalées)',
  })
  summary(@CurrentMembership() membership: CurrentMembershipContext): Promise<TreasurySummaryDto> {
    return this.accounts.summary(membership.organizationId);
  }

  @Get(':accountId')
  @RequirePermission(Permission.ACCOUNTS_READ)
  @ApiOperation({ summary: 'Détail d’un compte financier' })
  get(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<FinancialAccountDto> {
    return this.accounts.get(membership.organizationId, accountId);
  }

  @Post()
  @RequirePermission(Permission.ACCOUNTS_WRITE)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Créer un compte financier' })
  @ApiBody({ schema: zodToOpenApi(createFinancialAccountSchema, 'input') })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Body(new ZodPipe(createFinancialAccountSchema))
    body: z.output<typeof createFinancialAccountSchema>,
  ): Promise<FinancialAccountDto> {
    return this.accounts.create(user, membership, body);
  }

  @Patch(':accountId')
  @RequirePermission(Permission.ACCOUNTS_WRITE)
  @ApiOperation({ summary: 'Modifier un compte (ou le désactiver avec isActive=false)' })
  @ApiBody({ schema: zodToOpenApi(updateFinancialAccountSchema, 'input') })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Body(new ZodPipe(updateFinancialAccountSchema))
    body: z.output<typeof updateFinancialAccountSchema>,
  ): Promise<FinancialAccountDto> {
    return this.accounts.update(user, membership, accountId, body);
  }
}
