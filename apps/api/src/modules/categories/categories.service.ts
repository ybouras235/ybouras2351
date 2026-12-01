import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type CategoryDto,
  type createCategorySchema,
  type updateCategorySchema,
} from '@financepilot/contracts';
import { type Category, type Prisma } from '@prisma/client';
import { type z } from 'zod';
import {
  type AuthenticatedUser,
  type CurrentMembershipContext,
} from '../../common/auth/decorators';
import { AppException } from '../../common/errors/app-exception';
import { isUniqueViolation } from '../../common/errors/prisma-errors';
import { compact } from '../../common/utils/compact';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService, changedFields } from '../audit/audit.service';
import {
  type CategoryRuleViolation,
  checkDeletion,
  checkParent,
  checkPnlClass,
} from './domain/category-rules';
import { seedSystemCategories } from './domain/seed-system-categories';

type CreateInput = z.output<typeof createCategorySchema>;
type UpdateInput = z.output<typeof updateCategorySchema>;
type Tx = Prisma.TransactionClient | PrismaService;

const RULE_ERRORS: Record<CategoryRuleViolation, [string, HttpStatus]> = {
  PARENT_KIND_MISMATCH: [
    'La catégorie parente doit être de même nature (revenu ou dépense)',
    HttpStatus.BAD_REQUEST,
  ],
  PARENT_DEPTH_EXCEEDED: ['Un seul niveau de sous-catégories est possible', HttpStatus.BAD_REQUEST],
  PARENT_ARCHIVED: ['La catégorie parente est archivée', HttpStatus.BAD_REQUEST],
  PNL_CLASS_INCOMPATIBLE: [
    'Classement incompatible avec la nature de la catégorie',
    HttpStatus.BAD_REQUEST,
  ],
  CATEGORY_HAS_CHILDREN: ['Supprimez ou déplacez d’abord les sous-catégories', HttpStatus.CONFLICT],
  SYSTEM_CATEGORY_NOT_DELETABLE: [
    'Une catégorie proposée par défaut peut être archivée, pas supprimée',
    HttpStatus.CONFLICT,
  ],
  CATEGORY_IN_USE: [
    'Des transactions utilisent cette catégorie : archivez-la plutôt que de la supprimer',
    HttpStatus.CONFLICT,
  ],
};

function ruleException(violation: CategoryRuleViolation): AppException {
  const [message, status] = RULE_ERRORS[violation];
  return new AppException(violation, message, status);
}

const categoryNotFound = () =>
  new AppException('CATEGORY_NOT_FOUND', 'Catégorie introuvable', HttpStatus.NOT_FOUND);
const nameTaken = () =>
  new AppException(
    'CATEGORY_NAME_TAKEN',
    'Une catégorie de même nature porte déjà ce nom',
    HttpStatus.CONFLICT,
  );

export function toCategoryDto(category: Category): CategoryDto {
  return {
    id: category.id,
    kind: category.kind,
    name: category.name,
    pnlClass: category.pnlClass,
    parentId: category.parentId,
    color: category.color,
    isSystem: category.systemKey !== null,
    archived: category.archivedAt !== null,
  };
}

function auditable(category: Category): Record<string, unknown> {
  return {
    name: category.name,
    pnlClass: category.pnlClass,
    parentId: category.parentId,
    color: category.color,
    archived: category.archivedAt !== null,
  };
}

@Injectable()
export class CategoriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Catégories de l'organisation, parents suivis de leurs sous-catégories.
   * Les catégories système sont (re)créées si besoin : utile pour les organisations antérieures
   * à ce module.
   */
  async list(organizationId: string): Promise<CategoryDto[]> {
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { locale: true },
    });
    await seedSystemCategories(this.prisma, organizationId, organization.locale);
    const categories = await this.prisma.category.findMany({
      where: { organizationId },
      orderBy: [{ kind: 'asc' }, { name: 'asc' }],
    });
    const roots = categories.filter((c) => c.parentId === null);
    return roots
      .flatMap((root) => [root, ...categories.filter((c) => c.parentId === root.id)])
      .map(toCategoryDto);
  }

  async create(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    input: CreateInput,
  ): Promise<CategoryDto> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        if (input.parentId) {
          const parent = await this.find(tx, membership.organizationId, input.parentId);
          const violation = checkParent({
            child: { id: null, kind: input.kind, hasChildren: false },
            parent: { ...parent, archived: parent.archivedAt !== null },
          });
          if (violation) throw ruleException(violation);
        }
        const category = await tx.category.create({
          data: {
            organizationId: membership.organizationId,
            kind: input.kind,
            name: input.name,
            pnlClass: input.pnlClass,
            parentId: input.parentId ?? null,
            color: input.color,
          },
        });
        await this.audit.record(
          {
            organizationId: membership.organizationId,
            actorUserId: actor.userId,
            action: 'category.created',
            entityType: 'category',
            entityId: category.id,
            after: { kind: category.kind, ...auditable(category) },
          },
          tx,
        );
        return toCategoryDto(category);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw nameTaken();
      throw error;
    }
  }

  async update(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    categoryId: string,
    input: UpdateInput,
  ): Promise<CategoryDto> {
    const { archived, parentId, ...fields } = input;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const before = await this.find(tx, membership.organizationId, categoryId);
        if (fields.pnlClass) {
          const violation = checkPnlClass(before.kind, fields.pnlClass);
          if (violation) throw ruleException(violation);
        }
        const children = await tx.category.count({
          where: { organizationId: membership.organizationId, parentId: before.id },
        });

        if (parentId) {
          const parent = await this.find(tx, membership.organizationId, parentId);
          const violation = checkParent({
            child: { id: before.id, kind: before.kind, hasChildren: children > 0 },
            parent: { ...parent, archived: parent.archivedAt !== null },
          });
          if (violation) throw ruleException(violation);
        }

        // Restaurer une sous-catégorie exige que son parent soit actif.
        const targetParentId = parentId === undefined ? before.parentId : parentId;
        if (archived === false && targetParentId) {
          const parent = await this.find(tx, membership.organizationId, targetParentId);
          if (parent.archivedAt) throw ruleException('PARENT_ARCHIVED');
        }

        const archivedAt =
          archived === undefined ? undefined : archived ? (before.archivedAt ?? new Date()) : null;
        const after = await tx.category.update({
          where: { id: before.id },
          data: {
            ...compact(fields),
            ...(parentId !== undefined ? { parentId } : {}),
            ...(archivedAt !== undefined ? { archivedAt } : {}),
          },
        });
        // Archiver une catégorie archive aussi ses sous-catégories.
        if (archived === true) {
          await tx.category.updateMany({
            where: {
              organizationId: membership.organizationId,
              parentId: before.id,
              archivedAt: null,
            },
            data: { archivedAt: new Date() },
          });
        }

        const diff = changedFields(auditable(before), auditable(after));
        if (diff) {
          await this.audit.record(
            {
              organizationId: membership.organizationId,
              actorUserId: actor.userId,
              action:
                archived === true
                  ? 'category.archived'
                  : archived === false
                    ? 'category.restored'
                    : 'category.updated',
              entityType: 'category',
              entityId: after.id,
              before: diff.before as Prisma.InputJsonValue,
              after: diff.after as Prisma.InputJsonValue,
            },
            tx,
          );
        }
        return toCategoryDto(after);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw nameTaken();
      throw error;
    }
  }

  async remove(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    categoryId: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const category = await this.find(tx, membership.organizationId, categoryId);
      const children = await tx.category.count({
        where: { organizationId: membership.organizationId, parentId: category.id },
      });
      const usage = await tx.transaction.count({
        where: { organizationId: membership.organizationId, categoryId: category.id },
      });
      const violation = checkDeletion({
        isSystem: category.systemKey !== null,
        hasChildren: children > 0,
        inUse: usage > 0,
      });
      if (violation) throw ruleException(violation);
      await tx.category.delete({ where: { id: category.id } });
      await this.audit.record(
        {
          organizationId: membership.organizationId,
          actorUserId: actor.userId,
          action: 'category.deleted',
          entityType: 'category',
          entityId: category.id,
          before: { kind: category.kind, ...auditable(category) },
        },
        tx,
      );
    });
  }

  private async find(tx: Tx, organizationId: string, categoryId: string): Promise<Category> {
    // Toujours bornée à l'organisation : un identifiant d'une autre organisation donne 404.
    const category = await tx.category.findFirst({ where: { id: categoryId, organizationId } });
    if (!category) throw categoryNotFound();
    return category;
  }
}
