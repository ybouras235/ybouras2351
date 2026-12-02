import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  StreamableFile,
} from '@nestjs/common';
import { type OrganizationDto, Permission, scheduleDeletionSchema } from '@financepilot/contracts';
import { ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type z } from 'zod';
import {
  type AuthenticatedUser,
  CurrentMembership,
  type CurrentMembershipContext,
  CurrentUser,
  RequirePermission,
} from '../../common/auth/decorators';
import { zodToOpenApi } from '../../common/openapi/zod-to-openapi';
import { ZodPipe } from '../../common/validation/zod.pipe';
import { OrganizationDataService } from './organization-data.service';

@ApiTags('Organisations')
@Controller({ path: 'orgs/:orgId', version: '1' })
export class OrganizationDataController {
  constructor(private readonly data: OrganizationDataService) {}

  @Get('data-export')
  @RequirePermission(Permission.ORG_EXPORT)
  @ApiOperation({ summary: 'Export complet des données de l’organisation (archive ZIP)' })
  async export(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
  ): Promise<StreamableFile> {
    const file = await this.data.export(user, membership);
    return new StreamableFile(file.content, {
      type: 'application/zip',
      disposition: `attachment; filename="${file.fileName}"`,
      length: file.content.length,
    });
  }

  @Post('deletion')
  @HttpCode(HttpStatus.OK)
  @RequirePermission(Permission.ORG_DELETE)
  @ApiOperation({ summary: 'Programmer la suppression définitive de l’organisation' })
  @ApiBody({ schema: zodToOpenApi(scheduleDeletionSchema, 'input') })
  schedule(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Body(new ZodPipe(scheduleDeletionSchema)) body: z.output<typeof scheduleDeletionSchema>,
  ): Promise<OrganizationDto> {
    return this.data.scheduleDeletion(user, membership, body);
  }

  @Delete('deletion')
  @RequirePermission(Permission.ORG_DELETE)
  @ApiOperation({ summary: 'Annuler la suppression programmée' })
  cancel(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
  ): Promise<OrganizationDto> {
    return this.data.cancelDeletion(user, membership);
  }
}
