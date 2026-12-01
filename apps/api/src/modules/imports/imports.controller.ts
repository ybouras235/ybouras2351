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
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  exportOptionsSchema,
  type ImportBatchDto,
  importMappingSchema,
  type ImportRowDto,
  type ImportRowListDto,
  importRowsQuerySchema,
  MAX_IMPORT_FILE_BYTES,
  Permission,
  updateImportRowSchema,
} from '@financepilot/contracts';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type Response } from 'express';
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
import { ExportsService } from '../exports/exports.service';
import { sendFile } from '../exports/send-file';
import { ImportsService } from './imports.service';

/** Fichier reçu par multer (stockage en mémoire, jamais écrit sur disque). */
interface UploadedImportFile {
  originalname: string;
  buffer: Buffer;
  size: number;
}

@ApiTags('Imports')
@Controller({ path: 'orgs/:orgId/imports', version: '1' })
export class ImportsController {
  constructor(
    private readonly imports: ImportsService,
    private readonly exports: ExportsService,
  ) {}

  @Get()
  @RequirePermission(Permission.IMPORTS_RUN)
  @ApiOperation({ summary: 'Derniers imports de l’organisation' })
  list(@CurrentMembership() membership: CurrentMembershipContext): Promise<ImportBatchDto[]> {
    return this.imports.list(membership.organizationId);
  }

  @Get('template')
  @RequirePermission(Permission.IMPORTS_RUN)
  @ApiOperation({ summary: 'Télécharger le fichier modèle (CSV ou XLSX)' })
  async template(
    @Query(new ZodPipe(exportOptionsSchema)) options: z.output<typeof exportOptionsSchema>,
    @Res() res: Response,
  ): Promise<void> {
    sendFile(res, await this.exports.importTemplate(options));
  }

  @Post()
  @RequirePermission(Permission.IMPORTS_RUN)
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: MAX_IMPORT_FILE_BYTES + 1, files: 1 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } },
  })
  @ApiOperation({
    summary: 'Étapes 1-2 : envoyer un fichier CSV ou XLSX (5 Mo, 5 000 lignes au plus)',
  })
  upload(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @UploadedFile() file: UploadedImportFile | undefined,
  ): Promise<ImportBatchDto> {
    return this.imports.upload(user, membership, file);
  }

  @Get(':importId')
  @RequirePermission(Permission.IMPORTS_RUN)
  @ApiOperation({ summary: 'Détail d’un import' })
  get(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('importId', ParseUUIDPipe) importId: string,
  ): Promise<ImportBatchDto> {
    return this.imports.get(membership.organizationId, importId);
  }

  @Put(':importId/mapping')
  @RequirePermission(Permission.IMPORTS_RUN)
  @ApiOperation({
    summary: 'Étapes 3-6 : associer les colonnes, vérifier les lignes et détecter les doublons',
  })
  @ApiBody({ schema: zodToOpenApi(importMappingSchema, 'input') })
  mapping(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('importId', ParseUUIDPipe) importId: string,
    @Body(new ZodPipe(importMappingSchema)) body: z.output<typeof importMappingSchema>,
  ): Promise<ImportBatchDto> {
    return this.imports.applyMapping(membership, importId, body);
  }

  @Get(':importId/rows')
  @RequirePermission(Permission.IMPORTS_RUN)
  @ApiOperation({
    summary: 'Prévisualisation des lignes (filtrables : valides, en erreur, doublons)',
  })
  rows(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('importId', ParseUUIDPipe) importId: string,
    @Query(new ZodPipe(importRowsQuerySchema)) query: z.output<typeof importRowsQuerySchema>,
  ): Promise<ImportRowListDto> {
    return this.imports.rows(membership.organizationId, importId, query);
  }

  @Patch(':importId/rows/:rowId')
  @RequirePermission(Permission.IMPORTS_RUN)
  @ApiOperation({ summary: 'Importer ou écarter une ligne (doublon probable)' })
  decide(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('importId', ParseUUIDPipe) importId: string,
    @Param('rowId', ParseUUIDPipe) rowId: string,
    @Body(new ZodPipe(updateImportRowSchema)) body: z.output<typeof updateImportRowSchema>,
  ): Promise<ImportRowDto> {
    return this.imports.decide(membership.organizationId, importId, rowId, body.decision);
  }

  @Post(':importId/commit')
  @RequirePermission(Permission.IMPORTS_RUN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Étape 7 : confirmer, les lignes retenues deviennent des transactions en brouillon',
  })
  commit(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('importId', ParseUUIDPipe) importId: string,
  ): Promise<ImportBatchDto> {
    return this.imports.commit(user, membership, importId);
  }

  @Post(':importId/validate')
  @RequirePermission(Permission.TRANSACTIONS_VALIDATE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Valider en une fois les transactions en brouillon de cet import' })
  validate(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('importId', ParseUUIDPipe) importId: string,
  ): Promise<{ validated: number }> {
    return this.imports.validateTransactions(user, membership, importId);
  }

  @Get(':importId/report')
  @RequirePermission(Permission.IMPORTS_RUN)
  @ApiOperation({ summary: 'Étape 8 : rapport des lignes importées, écartées et rejetées' })
  async report(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('importId', ParseUUIDPipe) importId: string,
    @Query(new ZodPipe(exportOptionsSchema)) options: z.output<typeof exportOptionsSchema>,
    @Res() res: Response,
  ): Promise<void> {
    const { batch, rows } = await this.imports.reportRows(membership.organizationId, importId);
    sendFile(
      res,
      await this.exports.importReport(membership.organizationId, batch.fileName, rows, options),
    );
  }

  @Delete(':importId')
  @RequirePermission(Permission.IMPORTS_RUN)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Abandonner un import non confirmé (ses lignes sont supprimées)' })
  async cancel(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('importId', ParseUUIDPipe) importId: string,
  ): Promise<void> {
    await this.imports.cancel(user, membership, importId);
  }
}
