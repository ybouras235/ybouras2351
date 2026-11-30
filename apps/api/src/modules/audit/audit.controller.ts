import { Controller, Get, Query } from '@nestjs/common';
import {
  auditLogQuerySchema,
  type AuditLogDto,
  type Paginated,
  Permission,
} from '@financepilot/contracts';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import {
  CurrentMembership,
  type CurrentMembershipContext,
  RequirePermission,
} from '../../common/auth/decorators';
import { ZodPipe } from '../../common/validation/zod.pipe';
import { PrismaService } from '../../infra/prisma/prisma.service';

@ApiTags('Audit')
@Controller({ path: 'orgs/:orgId/audit-logs', version: '1' })
export class AuditController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @RequirePermission(Permission.AUDIT_READ)
  @ApiOperation({ summary: 'Journal d’audit de l’organisation (du plus récent au plus ancien)' })
  async list(
    @CurrentMembership() membership: CurrentMembershipContext,
    @Query(new ZodPipe(auditLogQuerySchema)) query: z.output<typeof auditLogQuerySchema>,
  ): Promise<Paginated<AuditLogDto>> {
    const where = {
      organizationId: membership.organizationId,
      ...(query.action ? { action: query.action } : {}),
    };
    const [total, logs] = await this.prisma.$transaction([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    const actorIds = [
      ...new Set(logs.map((log) => log.actorUserId).filter((id): id is string => id !== null)),
    ];
    const actors = await this.prisma.user.findMany({
      where: { id: { in: actorIds } },
      select: { id: true, fullName: true },
    });
    const actorById = new Map(actors.map((actor) => [actor.id, actor]));

    return {
      data: logs.map((log) => ({
        id: log.id,
        action: log.action,
        entityType: log.entityType,
        entityId: log.entityId,
        actor: log.actorUserId ? (actorById.get(log.actorUserId) ?? null) : null,
        before: log.before,
        after: log.after,
        ip: log.ip,
        createdAt: log.createdAt.toISOString(),
      })),
      meta: { page: query.page, pageSize: query.pageSize, total },
    };
  }
}
