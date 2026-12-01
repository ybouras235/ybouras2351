import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  type BudgetAlertDto,
  type BudgetDetailDto,
  budgetLinesSchema,
  type BudgetSummaryDto,
  createBudgetSchema,
  Permission,
  updateBudgetSchema,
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
import { BudgetsService } from './budgets.service';

const listQuery = z.object({
  includeArchived: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});

@ApiTags('Budgets')
@Controller({ path: 'orgs/:orgId/budgets', version: '1' })
export class BudgetsController {
  constructor(private readonly budgets: BudgetsService) {}

  @Get()
  @RequirePermission(Permission.BUDGETS_READ)
  @ApiOperation({ summary: 'Budgets avec totaux budgétés et réalisés' })
  list(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Query(new ZodPipe(listQuery)) query: z.output<typeof listQuery>,
  ): Promise<BudgetSummaryDto[]> {
    return this.budgets.list(membership.organizationId, query.includeArchived);
  }

  @Get('alerts')
  @RequirePermission(Permission.BUDGETS_READ)
  @ApiOperation({
    summary: 'Lignes en alerte (seuil atteint ou dépassement) sur la période en cours',
  })
  alerts(@CurrentMembership() membership: CurrentMembershipContext): Promise<BudgetAlertDto[]> {
    return this.budgets.alerts(membership.organizationId);
  }

  @Get(':budgetId')
  @RequirePermission(Permission.BUDGETS_READ)
  @ApiOperation({
    summary: 'Budget détaillé et comparaison budget / réel par catégorie et par période',
  })
  get(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('budgetId', ParseUUIDPipe) budgetId: string,
  ): Promise<BudgetDetailDto> {
    return this.budgets.get(membership.organizationId, budgetId);
  }

  @Post()
  @RequirePermission(Permission.BUDGETS_WRITE)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Créer un budget mensuel, trimestriel ou annuel (brouillon)' })
  @ApiBody({ schema: zodToOpenApi(createBudgetSchema, 'input') })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Body(new ZodPipe(createBudgetSchema)) body: z.output<typeof createBudgetSchema>,
  ): Promise<BudgetDetailDto> {
    return this.budgets.create(user, membership, body);
  }

  @Patch(':budgetId')
  @RequirePermission(Permission.BUDGETS_WRITE)
  @ApiOperation({ summary: 'Renommer un budget ou changer son seuil d’alerte' })
  @ApiBody({ schema: zodToOpenApi(updateBudgetSchema, 'input') })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('budgetId', ParseUUIDPipe) budgetId: string,
    @Body(new ZodPipe(updateBudgetSchema)) body: z.output<typeof updateBudgetSchema>,
  ): Promise<BudgetDetailDto> {
    return this.budgets.update(user, membership, budgetId, body);
  }

  @Put(':budgetId/lines')
  @RequirePermission(Permission.BUDGETS_WRITE)
  @ApiOperation({ summary: 'Saisir les montants par catégorie et par période (brouillon)' })
  @ApiBody({ schema: zodToOpenApi(budgetLinesSchema, 'input') })
  lines(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('budgetId', ParseUUIDPipe) budgetId: string,
    @Body(new ZodPipe(budgetLinesSchema)) body: z.output<typeof budgetLinesSchema>,
  ): Promise<BudgetDetailDto> {
    return this.budgets.setLines(user, membership, budgetId, body);
  }

  @Post(':budgetId/activate')
  @RequirePermission(Permission.BUDGETS_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Activer un brouillon (archive le budget qu’il révise)' })
  activate(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('budgetId', ParseUUIDPipe) budgetId: string,
  ): Promise<BudgetDetailDto> {
    return this.budgets.activate(user, membership, budgetId);
  }

  @Post(':budgetId/revise')
  @RequirePermission(Permission.BUDGETS_WRITE)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Créer une révision (brouillon modifiable) d’un budget actif' })
  revise(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('budgetId', ParseUUIDPipe) budgetId: string,
  ): Promise<BudgetDetailDto> {
    return this.budgets.revise(user, membership, budgetId);
  }

  @Post(':budgetId/archive')
  @RequirePermission(Permission.BUDGETS_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archiver un budget actif' })
  archive(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('budgetId', ParseUUIDPipe) budgetId: string,
  ): Promise<BudgetDetailDto> {
    return this.budgets.archive(user, membership, budgetId);
  }

  @Delete(':budgetId')
  @RequirePermission(Permission.BUDGETS_WRITE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer un brouillon' })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('budgetId', ParseUUIDPipe) budgetId: string,
  ): Promise<void> {
    await this.budgets.remove(user, membership, budgetId);
  }
}
