import { Controller, Get, HttpStatus, Param, Query, Res } from '@nestjs/common';
import {
  hasPermission,
  Permission,
  REPORT_TYPES,
  type ReportType,
  reportQuerySchema,
} from '@financepilot/contracts';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { type Response } from 'express';
import { z } from 'zod';
import {
  type AuthenticatedUser,
  CurrentMembership,
  type CurrentMembershipContext,
  CurrentUser,
  RequirePermission,
} from '../../common/auth/decorators';
import { AppException } from '../../common/errors/app-exception';
import { ZodPipe } from '../../common/validation/zod.pipe';
import { AuditService } from '../audit/audit.service';
import { sendFile } from '../exports/send-file';
import { reportCsv, reportHtml, reportXlsx } from './domain/render';
import { PdfService } from './pdf.service';
import { ReportsService } from './reports.service';

const typeSchema = z.enum(REPORT_TYPES);

const FILE_NAMES: Record<ReportType, string> = {
  summary: 'resume-financier',
  revenueByPeriod: 'revenus-par-periode',
  expensesByPeriod: 'depenses-par-periode',
  expensesByCategory: 'depenses-par-categorie',
  profitAndLoss: 'resultat-estime',
  receivables: 'creances-clients',
  payables: 'dettes-fournisseurs',
  budgetVsActual: 'budget-et-reel',
  cashFlow: 'flux-de-tresorerie',
};
const CONTENT_TYPES = {
  pdf: 'application/pdf',
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
} as const;

@ApiTags('Rapports')
@Controller({ path: 'orgs/:orgId/reports', version: '1' })
export class ReportsController {
  constructor(
    private readonly reports: ReportsService,
    private readonly pdf: PdfService,
    private readonly audit: AuditService,
  ) {}

  @Get(':type')
  @RequirePermission(Permission.REPORTS_READ)
  @ApiParam({ name: 'type', enum: REPORT_TYPES })
  @ApiOperation({
    summary: 'Rapport financier : aperçu JSON, ou fichier PDF, CSV ou XLSX (permission d’export)',
  })
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('type', new ZodPipe(typeSchema)) type: ReportType,
    @Query(new ZodPipe(reportQuerySchema)) query: z.output<typeof reportQuerySchema>,
    @Res() res: Response,
  ): Promise<void> {
    if (query.format !== 'json' && !hasPermission(membership.role, Permission.DATA_EXPORT)) {
      throw new AppException(
        'FORBIDDEN',
        'Votre rôle ne permet pas d’exporter des données',
        HttpStatus.FORBIDDEN,
      );
    }
    const report = await this.reports.build(membership.organizationId, type, query);
    if (query.format === 'json') {
      res.json(report);
      return;
    }
    const buffer =
      query.format === 'pdf'
        ? await this.pdf.render(reportHtml(report, query.locale), {
            // La date de génération figure en en-tête ; le pied de page reste neutre (pas de mélange bidirectionnel).
            footer: report.organization,
            rtl: query.locale === 'ar',
          })
        : query.format === 'xlsx'
          ? await reportXlsx(report, query.locale)
          : reportCsv(report);
    await this.audit.record({
      organizationId: membership.organizationId,
      actorUserId: user.userId,
      action: 'report.exported',
      entityType: 'report',
      after: { type, format: query.format, period: report.periodLabel },
    });
    const day = new Date().toISOString().slice(0, 10);
    sendFile(res, {
      buffer,
      fileName: `financepilot-${FILE_NAMES[type]}-${day}.${query.format}`,
      contentType: CONTENT_TYPES[query.format],
    });
  }
}
