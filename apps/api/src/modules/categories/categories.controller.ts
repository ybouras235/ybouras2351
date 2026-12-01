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
import {
  type CategoryDto,
  createCategorySchema,
  Permission,
  updateCategorySchema,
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
import { CategoriesService } from './categories.service';

@ApiTags('Catégories')
@Controller({ path: 'orgs/:orgId/categories', version: '1' })
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  @RequirePermission(Permission.CATEGORIES_READ)
  @ApiOperation({
    summary: 'Catégories (système et personnalisées), parents suivis de leurs sous-catégories',
  })
  list(@CurrentMembership() membership: CurrentMembershipContext): Promise<CategoryDto[]> {
    return this.categories.list(membership.organizationId);
  }

  @Post()
  @RequirePermission(Permission.CATEGORIES_WRITE)
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Créer une catégorie ou une sous-catégorie' })
  @ApiBody({ schema: zodToOpenApi(createCategorySchema, 'input') })
  create(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Body(new ZodPipe(createCategorySchema)) body: z.output<typeof createCategorySchema>,
  ): Promise<CategoryDto> {
    return this.categories.create(user, membership, body);
  }

  @Patch(':categoryId')
  @RequirePermission(Permission.CATEGORIES_WRITE)
  @ApiOperation({ summary: 'Modifier, archiver ou restaurer une catégorie' })
  @ApiBody({ schema: zodToOpenApi(updateCategorySchema, 'input') })
  update(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
    @Body(new ZodPipe(updateCategorySchema)) body: z.output<typeof updateCategorySchema>,
  ): Promise<CategoryDto> {
    return this.categories.update(user, membership, categoryId, body);
  }

  @Delete(':categoryId')
  @RequirePermission(Permission.CATEGORIES_WRITE)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Supprimer une catégorie personnalisée sans sous-catégorie' })
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @CurrentMembership() membership: CurrentMembershipContext,
    @Param('categoryId', ParseUUIDPipe) categoryId: string,
  ): Promise<void> {
    return this.categories.remove(user, membership, categoryId);
  }
}
