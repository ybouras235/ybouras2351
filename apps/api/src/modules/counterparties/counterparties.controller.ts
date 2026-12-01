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
  Query,
} from '@nestjs/common';
import {
  type CounterpartyDto,
  counterpartyQuerySchema,
  createCounterpartySchema,
  Permission,
  updateCounterpartySchema,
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
import { CounterpartiesService } from './counterparties.service';

@ApiTags('Clients et fournisseurs')
@Controller({ path: 'orgs/:orgId/counterparties', version: '1' })
export class CounterpartiesController {
  constructor(private readonly counterparties: CounterpartiesService) {}

  @Get()
  @RequirePermission(Permission.COUNTERPARTIES_READ)
  @ApiOperation({
    summary: 'Clients ou fournisseurs, avec montants facturés, payés et restant dus par devise',
  })
  list(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Query(new ZodPipe(counterpartyQuerySchema)) query: z.output<typeof counterpartyQuerySchema>,
  ): Promise<CounterpartyDto[]> {
    return this.counterparties.list(membership.organizationId, query);
  }

  @Get(':counterpartyId')
  @RequirePermission(Permission.COUNTERPARTIES_READ)
  @ApiOperation({ summary: 'Détail d’un client ou d’un fournisseur' })
  get(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('counterpartyId', ParseUUIDPipe) counterpartyId: string,
  ): Promise<CounterpartyDto> {
    return this.counterparties.get(membership.organizationId, counterpartyId);
  }

  @Post()
  @RequirePermission(Permission.COUNTERPARTIES_WRITE)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Créer un client ou un fournisseur' })
  @ApiBody({ schema: zodToOpenApi(createCounterpartySchema, 'input') })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Body(new ZodPipe(createCounterpartySchema)) body: z.output<typeof createCounterpartySchema>,
  ): Promise<CounterpartyDto> {
    return this.counterparties.create(user, membership, body);
  }

  @Patch(':counterpartyId')
  @RequirePermission(Permission.COUNTERPARTIES_WRITE)
  @ApiOperation({ summary: 'Modifier ou archiver un client ou un fournisseur' })
  @ApiBody({ schema: zodToOpenApi(updateCounterpartySchema, 'input') })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('counterpartyId', ParseUUIDPipe) counterpartyId: string,
    @Body(new ZodPipe(updateCounterpartySchema)) body: z.output<typeof updateCounterpartySchema>,
  ): Promise<CounterpartyDto> {
    return this.counterparties.update(user, membership, counterpartyId, body);
  }
}
