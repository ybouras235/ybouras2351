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
  createInvitationSchema,
  type InvitationDto,
  type InvitationPreviewDto,
  Permission,
  tokenBodySchema,
} from '@financepilot/contracts';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  type AuthenticatedUser,
  AuthRateLimit,
  CurrentMembership,
  type CurrentMembershipContext,
  CurrentUser,
  Public,
  RequirePermission,
} from '../../common/auth/decorators';
import { zodToOpenApi } from '../../common/openapi/zod-to-openapi';
import { ZodPipe } from '../../common/validation/zod.pipe';
import { InvitationsService } from './invitations.service';

@ApiTags('Invitations')
@Controller({ path: 'orgs/:orgId/invitations', version: '1' })
export class InvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Get()
  @RequirePermission(Permission.MEMBERS_MANAGE)
  @ApiOperation({ summary: 'Invitations en attente' })
  list(@CurrentMembership() membership: CurrentMembershipContext): Promise<InvitationDto[]> {
    return this.invitations.listPending(membership.organizationId);
  }

  @Post()
  @RequirePermission(Permission.MEMBERS_MANAGE)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Inviter un collaborateur (email envoyé)' })
  @ApiBody({ schema: zodToOpenApi(createInvitationSchema, 'input') })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Body(new ZodPipe(createInvitationSchema)) body: z.output<typeof createInvitationSchema>,
  ): Promise<InvitationDto> {
    return this.invitations.create(user, membership, body);
  }

  @Delete(':invitationId')
  @RequirePermission(Permission.MEMBERS_MANAGE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Révoquer une invitation' })
  revoke(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('invitationId', ParseUUIDPipe) invitationId: string,
  ): Promise<void> {
    return this.invitations.revoke(user, membership, invitationId);
  }
}

/** Actions du destinataire d'une invitation, identifié par le jeton reçu par email. */
@ApiTags('Invitations')
@Controller({ path: 'invitations', version: '1' })
export class InvitationResponseController {
  constructor(private readonly invitations: InvitationsService) {}

  @Post('preview')
  @Public()
  @AuthRateLimit()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Consulter une invitation à partir de son jeton' })
  @ApiBody({ schema: zodToOpenApi(tokenBodySchema, 'input') })
  preview(
    @Body(new ZodPipe(tokenBodySchema)) body: { token: string },
  ): Promise<InvitationPreviewDto> {
    return this.invitations.preview(body.token);
  }

  @Post('accept')
  @AuthRateLimit()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Accepter une invitation (utilisateur connecté avec la même adresse)' })
  @ApiBody({ schema: zodToOpenApi(tokenBodySchema, 'input') })
  accept(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodPipe(tokenBodySchema)) body: { token: string },
  ): Promise<{ organizationId: string }> {
    return this.invitations.accept(user, body.token);
  }

  @Post('decline')
  @Public()
  @AuthRateLimit()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Refuser une invitation' })
  @ApiBody({ schema: zodToOpenApi(tokenBodySchema, 'input') })
  decline(@Body(new ZodPipe(tokenBodySchema)) body: { token: string }): Promise<void> {
    return this.invitations.decline(body.token);
  }
}
