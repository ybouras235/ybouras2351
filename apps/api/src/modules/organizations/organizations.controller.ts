import { Body, Controller, Get, HttpCode, HttpStatus, Patch, Post } from '@nestjs/common';
import {
  createOrganizationSchema,
  type OrganizationDto,
  Permission,
  updateOrganizationSchema,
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
import { PrismaService } from '../../infra/prisma/prisma.service';
import { baseCurrencyUsage, isBaseCurrencyLocked, toOrganizationDto } from './organization.mapper';
import { OrganizationsService } from './organizations.service';

@ApiTags('Organisations')
@Controller({ path: 'orgs', version: '1' })
export class OrganizationsController {
  constructor(
    private readonly organizations: OrganizationsService,
    private readonly prisma: PrismaService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Créer une organisation (le créateur en devient Owner)' })
  @ApiBody({ schema: zodToOpenApi(createOrganizationSchema, 'input') })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodPipe(createOrganizationSchema)) body: z.output<typeof createOrganizationSchema>,
  ): Promise<OrganizationDto> {
    return this.organizations.create(user, body);
  }

  @Get()
  @ApiOperation({ summary: 'Organisations dont l’utilisateur est membre' })
  async list(@CurrentUser() user: AuthenticatedUser): Promise<OrganizationDto[]> {
    const memberships = await this.prisma.organizationMember.findMany({
      where: { userId: user.userId, organization: { archivedAt: null } },
      include: { organization: { include: baseCurrencyUsage } },
      orderBy: { createdAt: 'asc' },
    });
    return memberships.map(({ organization: { _count, ...organization }, role }) =>
      toOrganizationDto(organization, role, isBaseCurrencyLocked({ _count })),
    );
  }

  @Get(':orgId')
  @RequirePermission(Permission.ORG_READ)
  @ApiOperation({ summary: 'Détail d’une organisation' })
  get(@CurrentMembership() membership: CurrentMembershipContext): Promise<OrganizationDto> {
    return this.organizations.get(membership);
  }

  @Patch(':orgId')
  @RequirePermission(Permission.ORG_UPDATE)
  @ApiOperation({ summary: 'Modifier les paramètres de l’organisation' })
  @ApiBody({ schema: zodToOpenApi(updateOrganizationSchema, 'input') })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Body(new ZodPipe(updateOrganizationSchema)) body: z.output<typeof updateOrganizationSchema>,
  ): Promise<OrganizationDto> {
    return this.organizations.update(user, membership, body);
  }
}
