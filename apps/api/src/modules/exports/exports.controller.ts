import { Controller, Get, Query, Res } from '@nestjs/common';
import {
  counterpartyQuerySchema,
  documentQuerySchema,
  exportOptionsSchema,
  Permission,
  transactionQuerySchema,
} from '@financepilot/contracts';
import { ApiOperation, ApiProduces, ApiTags } from '@nestjs/swagger';
import { type Response } from 'express';
import { z } from 'zod';
import {
  type AuthenticatedUser,
  CurrentMembership,
  type CurrentMembershipContext,
  CurrentUser,
  RequirePermission,
} from '../../common/auth/decorators';
import { ZodPipe } from '../../common/validation/zod.pipe';
import { ExportsService } from './exports.service';
import { sendFile } from './send-file';

const transactionsExport = transactionQuerySchema.extend(exportOptionsSchema.shape);
const documentsExport = documentQuerySchema.extend(exportOptionsSchema.shape);
const counterpartiesExport = counterpartyQuerySchema.extend(exportOptionsSchema.shape);

@ApiTags('Exports')
@ApiProduces('text/csv', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
@Controller({ path: 'orgs/:orgId/exports', version: '1' })
export class ExportsController {
  constructor(private readonly exports: ExportsService) {}

  @Get('transactions')
  @RequirePermission(Permission.DATA_EXPORT)
  @ApiOperation({ summary: 'Exporter les transactions filtrées (CSV ou XLSX)' })
  async transactions(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Query(new ZodPipe(transactionsExport)) query: z.output<typeof transactionsExport>,
    @Res() res: Response,
  ): Promise<void> {
    const { format, locale, ...filters } = query;
    sendFile(
      res,
      await this.exports.transactionsFile(user, membership, filters, { format, locale }),
    );
  }

  @Get('documents')
  @RequirePermission(Permission.DATA_EXPORT)
  @ApiOperation({ summary: 'Exporter les factures filtrées (CSV ou XLSX)' })
  async documents(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Query(new ZodPipe(documentsExport)) query: z.output<typeof documentsExport>,
    @Res() res: Response,
  ): Promise<void> {
    const { format, locale, ...filters } = query;
    sendFile(res, await this.exports.documentsFile(user, membership, filters, { format, locale }));
  }

  @Get('counterparties')
  @RequirePermission(Permission.DATA_EXPORT)
  @ApiOperation({ summary: 'Exporter les clients ou fournisseurs (CSV ou XLSX)' })
  async counterparties(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Query(new ZodPipe(counterpartiesExport)) query: z.output<typeof counterpartiesExport>,
    @Res() res: Response,
  ): Promise<void> {
    const { format, locale, ...filters } = query;
    sendFile(
      res,
      await this.exports.counterpartiesFile(user, membership, filters, { format, locale }),
    );
  }
}
