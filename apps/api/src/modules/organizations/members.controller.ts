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
} from '@nestjs/common';
import { type MemberDto, Permission, updateMemberRoleSchema } from '@financepilot/contracts';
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
import { MembersService } from './members.service';

@ApiTags('Membres')
@Controller({ path: 'orgs/:orgId', version: '1' })
export class MembersController {
  constructor(private readonly members: MembersService) {}

  @Get('members')
  @RequirePermission(Permission.MEMBERS_READ)
  @ApiOperation({ summary: 'Membres de l’organisation' })
  list(@CurrentMembership() membership: CurrentMembershipContext): Promise<MemberDto[]> {
    return this.members.list(membership.organizationId);
  }

  @Patch('members/:memberId')
  @RequirePermission(Permission.MEMBERS_MANAGE)
  @ApiOperation({ summary: 'Changer le rôle d’un membre' })
  @ApiBody({ schema: zodToOpenApi(updateMemberRoleSchema, 'input') })
  changeRole(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Body(new ZodPipe(updateMemberRoleSchema)) body: z.output<typeof updateMemberRoleSchema>,
  ): Promise<MemberDto> {
    return this.members.changeRole(user, membership, memberId, body.role);
  }

  @Delete('members/:memberId')
  @RequirePermission(Permission.MEMBERS_MANAGE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Retirer un membre' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('memberId', ParseUUIDPipe) memberId: string,
  ): Promise<void> {
    return this.members.remove(user, membership, memberId);
  }

  @Post('leave')
  @RequirePermission(Permission.ORG_READ)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Quitter l’organisation' })
  leave(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
  ): Promise<void> {
    return this.members.remove(user, membership, membership.id);
  }
}
