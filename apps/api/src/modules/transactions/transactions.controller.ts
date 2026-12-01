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
  Query,
} from '@nestjs/common';
import {
  createTransactionSchema,
  createTransferSchema,
  Permission,
  type TransactionDto,
  type TransactionHistoryEntryDto,
  type TransactionListDto,
  transactionQuerySchema,
  updateTransactionSchema,
  voidTransactionSchema,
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
import { TransactionsService } from './transactions.service';

@ApiTags('Transactions')
@Controller({ path: 'orgs/:orgId', version: '1' })
export class TransactionsController {
  constructor(private readonly transactions: TransactionsService) {}

  @Get('transactions')
  @RequirePermission(Permission.TRANSACTIONS_READ)
  @ApiOperation({
    summary: 'Transactions filtrées, triées et paginées, avec les totaux validés par devise',
  })
  list(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Query(new ZodPipe(transactionQuerySchema)) query: z.output<typeof transactionQuerySchema>,
  ): Promise<TransactionListDto> {
    return this.transactions.list(membership.organizationId, query);
  }

  @Get('transactions/:transactionId')
  @RequirePermission(Permission.TRANSACTIONS_READ)
  @ApiOperation({ summary: 'Détail d’une transaction' })
  get(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ): Promise<TransactionDto> {
    return this.transactions.get(membership.organizationId, transactionId);
  }

  @Get('transactions/:transactionId/history')
  @RequirePermission(Permission.TRANSACTIONS_READ)
  @ApiOperation({ summary: 'Historique des modifications d’une transaction' })
  history(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ): Promise<TransactionHistoryEntryDto[]> {
    return this.transactions.history(membership.organizationId, transactionId);
  }

  @Post('transactions')
  @RequirePermission(Permission.TRANSACTIONS_WRITE)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Saisir un revenu, une dépense ou un ajustement (brouillon, ou validé si autorisé)',
  })
  @ApiBody({ schema: zodToOpenApi(createTransactionSchema, 'input') })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Body(new ZodPipe(createTransactionSchema)) body: z.output<typeof createTransactionSchema>,
  ): Promise<TransactionDto> {
    return this.transactions.create(user, membership, body);
  }

  @Post('transfers')
  @RequirePermission(Permission.TRANSACTIONS_WRITE)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Transfert entre deux comptes (deux écritures liées, ni revenu ni dépense)',
  })
  @ApiBody({ schema: zodToOpenApi(createTransferSchema, 'input') })
  createTransfer(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Body(new ZodPipe(createTransferSchema)) body: z.output<typeof createTransferSchema>,
  ): Promise<TransactionDto[]> {
    return this.transactions.createTransfer(user, membership, body);
  }

  @Patch('transactions/:transactionId')
  @RequirePermission(Permission.TRANSACTIONS_WRITE)
  @ApiOperation({ summary: 'Modifier un brouillon (version obligatoire)' })
  @ApiBody({ schema: zodToOpenApi(updateTransactionSchema, 'input') })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Body(new ZodPipe(updateTransactionSchema)) body: z.output<typeof updateTransactionSchema>,
  ): Promise<TransactionDto> {
    return this.transactions.update(user, membership, transactionId, body);
  }

  @Post('transactions/:transactionId/validate')
  @RequirePermission(Permission.TRANSACTIONS_VALIDATE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Valider un brouillon (les deux écritures d’un transfert ensemble)' })
  validate(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ): Promise<TransactionDto> {
    return this.transactions.validate(user, membership, transactionId);
  }

  @Post('transactions/:transactionId/void')
  @RequirePermission(Permission.TRANSACTIONS_VALIDATE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Annuler une transaction (motif obligatoire, elle reste visible)' })
  @ApiBody({ schema: zodToOpenApi(voidTransactionSchema, 'input') })
  void(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
    @Body(new ZodPipe(voidTransactionSchema)) body: z.output<typeof voidTransactionSchema>,
  ): Promise<TransactionDto> {
    return this.transactions.void(user, membership, transactionId, body.reason);
  }

  @Delete('transactions/:transactionId')
  @RequirePermission(Permission.TRANSACTIONS_WRITE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer un brouillon (une transaction validée s’annule)' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ): Promise<void> {
    return this.transactions.remove(user, membership, transactionId);
  }
}
