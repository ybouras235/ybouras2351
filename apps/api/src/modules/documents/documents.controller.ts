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
  cancelDocumentSchema,
  createDocumentSchema,
  createPaymentSchema,
  type DocumentDto,
  type DocumentListDto,
  documentQuerySchema,
  Permission,
  updateDocumentSchema,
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
import { DocumentsService } from './documents.service';

@ApiTags('Revenus et dépenses (factures)')
@Controller({ path: 'orgs/:orgId/documents', version: '1' })
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  @RequirePermission(Permission.DOCUMENTS_READ)
  @ApiOperation({
    summary: 'Factures émises ou fournisseurs, filtrées, avec totaux facturé / payé / reste dû',
  })
  list(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Query(new ZodPipe(documentQuerySchema)) query: z.output<typeof documentQuerySchema>,
  ): Promise<DocumentListDto> {
    return this.documents.list(membership.organizationId, query);
  }

  @Get(':documentId')
  @RequirePermission(Permission.DOCUMENTS_READ)
  @ApiOperation({ summary: 'Détail d’un document et de ses paiements' })
  get(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ): Promise<DocumentDto> {
    return this.documents.get(membership.organizationId, documentId);
  }

  @Post()
  @RequirePermission(Permission.DOCUMENTS_WRITE)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Créer un document en brouillon (HT, taux de TVA → TVA et TTC calculés)',
  })
  @ApiBody({ schema: zodToOpenApi(createDocumentSchema, 'input') })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Body(new ZodPipe(createDocumentSchema)) body: z.output<typeof createDocumentSchema>,
  ): Promise<DocumentDto> {
    return this.documents.create(user, membership, body);
  }

  @Patch(':documentId')
  @RequirePermission(Permission.DOCUMENTS_WRITE)
  @ApiOperation({ summary: 'Modifier un document (verrouillage optimiste par version)' })
  @ApiBody({ schema: zodToOpenApi(updateDocumentSchema, 'input') })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Body(new ZodPipe(updateDocumentSchema)) body: z.output<typeof updateDocumentSchema>,
  ): Promise<DocumentDto> {
    return this.documents.update(user, membership, documentId, body);
  }

  @Post(':documentId/issue')
  @RequirePermission(Permission.DOCUMENTS_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Émettre un brouillon : montants figés' })
  issue(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ): Promise<DocumentDto> {
    return this.documents.issue(user, membership, documentId);
  }

  @Post(':documentId/cancel')
  @RequirePermission(Permission.DOCUMENTS_WRITE)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Annuler un document sans paiement actif' })
  @ApiBody({ schema: zodToOpenApi(cancelDocumentSchema, 'input') })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Body(new ZodPipe(cancelDocumentSchema)) body: z.output<typeof cancelDocumentSchema>,
  ): Promise<DocumentDto> {
    return this.documents.cancel(user, membership, documentId, body.reason);
  }

  @Delete(':documentId')
  @RequirePermission(Permission.DOCUMENTS_WRITE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer un brouillon' })
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('documentId', ParseUUIDPipe) documentId: string,
  ): Promise<void> {
    await this.documents.remove(user, membership, documentId);
  }

  @Post(':documentId/payments')
  @RequirePermission(Permission.DOCUMENTS_WRITE)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Enregistrer un paiement (partiel ou total) : crée la transaction liée',
  })
  @ApiBody({ schema: zodToOpenApi(createPaymentSchema, 'input') })
  addPayment(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('documentId', ParseUUIDPipe) documentId: string,
    @Body(new ZodPipe(createPaymentSchema)) body: z.output<typeof createPaymentSchema>,
  ): Promise<DocumentDto> {
    return this.documents.addPayment(user, membership, documentId, body);
  }
}
