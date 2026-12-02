import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { OrganizationDataService } from './organization-data.service';
import { daysAgo, RETENTION_DAYS } from './retention-policy';

export type RetentionResult = Record<string, number>;

/** Maintenance quotidienne : suppressions d'organisations arrivées à échéance et conservation. */
@Injectable()
export class RetentionService {
  private readonly logger = new Logger(RetentionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly organizationData: OrganizationDataService,
  ) {}

  async run(now: Date = new Date()): Promise<RetentionResult> {
    const p = this.prisma;
    const before = (days: number) => daysAgo(now, days);
    const result: RetentionResult = {};

    result.organizations = await this.organizationData.purgeDue(now);

    result.sessions = (
      await p.session.deleteMany({
        where: {
          OR: [
            { expiresAt: { lt: before(RETENTION_DAYS.sessions) } },
            { revokedAt: { lt: before(RETENTION_DAYS.sessions) } },
          ],
        },
      })
    ).count;

    result.userTokens = (
      await p.userToken.deleteMany({
        where: {
          OR: [
            { expiresAt: { lt: before(RETENTION_DAYS.userTokens) } },
            { usedAt: { lt: before(RETENTION_DAYS.userTokens) } },
          ],
        },
      })
    ).count;

    const oldInvitation = before(RETENTION_DAYS.invitations);
    result.invitations = (
      await p.invitation.deleteMany({
        where: {
          createdAt: { lt: oldInvitation },
          OR: [
            { acceptedAt: { not: null } },
            { declinedAt: { not: null } },
            { revokedAt: { not: null } },
            { expiresAt: { lt: oldInvitation } },
          ],
        },
      })
    ).count;

    result.notifications = (
      await p.notification.deleteMany({
        where: {
          OR: [
            { readAt: { lt: before(RETENTION_DAYS.readNotifications) } },
            { createdAt: { lt: before(RETENTION_DAYS.notifications) } },
          ],
        },
      })
    ).count;

    result.unverifiedUsers = (
      await p.user.deleteMany({
        where: {
          emailVerifiedAt: null,
          createdAt: { lt: before(RETENTION_DAYS.unverifiedUsers) },
          memberships: { none: {} },
        },
      })
    ).count;

    // Imports jamais confirmés : comme une annulation manuelle (lignes effacées, lot annulé).
    const abandoned = await p.importBatch.findMany({
      where: {
        status: { in: ['PARSED', 'PREVIEWED'] },
        createdAt: { lt: before(RETENTION_DAYS.abandonedImports) },
      },
      select: { id: true },
    });
    const ids = abandoned.map((b) => b.id);
    if (ids.length > 0) {
      await p.$transaction([
        p.importRow.deleteMany({ where: { batchId: { in: ids } } }),
        p.importBatch.updateMany({ where: { id: { in: ids } }, data: { status: 'CANCELLED' } }),
      ]);
    }
    result.abandonedImports = ids.length;

    this.logger.log(result, 'Maintenance quotidienne terminée');
    return result;
  }
}
