import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import {
  createExchangeRateSchema,
  type ExchangeRateDto,
  Permission,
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
import { ExchangeRatesService } from './exchange-rates.service';

@ApiTags('Taux de change')
@Controller({ path: 'orgs/:orgId/exchange-rates', version: '1' })
export class ExchangeRatesController {
  constructor(private readonly rates: ExchangeRatesService) {}

  @Get()
  @RequirePermission(Permission.ACCOUNTS_READ)
  @ApiOperation({
    summary: 'Taux de change saisis (vers la devise de base), du plus récent au plus ancien',
  })
  list(@CurrentMembership() membership: CurrentMembershipContext): Promise<ExchangeRateDto[]> {
    return this.rates.list(membership.organizationId);
  }

  @Post()
  @RequirePermission(Permission.ACCOUNTS_WRITE)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Saisir un taux (remplace celui de la même devise à la même date)' })
  @ApiBody({ schema: zodToOpenApi(createExchangeRateSchema, 'input') })
  upsert(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Body(new ZodPipe(createExchangeRateSchema)) body: z.output<typeof createExchangeRateSchema>,
  ): Promise<ExchangeRateDto> {
    return this.rates.upsert(user, membership, body);
  }

  @Delete(':rateId')
  @RequirePermission(Permission.ACCOUNTS_WRITE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer un taux' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('rateId', ParseUUIDPipe) rateId: string,
  ): Promise<void> {
    return this.rates.remove(user, membership, rateId);
  }
}
