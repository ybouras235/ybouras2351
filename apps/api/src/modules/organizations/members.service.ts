import { HttpStatus, Injectable } from '@nestjs/common';
import { type MemberDto } from '@financepilot/contracts';
import { type Prisma, type Role } from '@prisma/client';
import {
  type AuthenticatedUser,
  type CurrentMembershipContext,
} from '../../common/auth/decorators';
import { AppException } from '../../common/errors/app-exception';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { memberRuleException } from './domain/member-errors';
import { checkRemoval, checkRoleChange } from './domain/member-rules';

const memberNotFound = () =>
  new AppException('MEMBER_NOT_FOUND', 'Membre introuvable', HttpStatus.NOT_FOUND);

@Injectable()
export class MembersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(organizationId: string): Promise<MemberDto[]> {
    const members = await this.prisma.organizationMember.findMany({
      where: { organizationId },
      include: { user: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'asc' },
    });
    return members.map((m) => ({
      id: m.id,
      userId: m.userId,
      fullName: m.user.fullName,
      email: m.user.email,
      role: m.role,
      joinedAt: m.createdAt.toISOString(),
    }));
  }

  async changeRole(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    memberId: string,
    newRole: Role,
  ): Promise<MemberDto> {
    const change = await this.prisma.$transaction(async (tx) => {
      const target = await this.findInOrganization(tx, membership.organizationId, memberId);
      const ownerCount = await this.lockOwners(tx, membership.organizationId);
      const violation = checkRoleChange({
        actorRole: membership.role,
        targetCurrentRole: target.role,
        newRole,
        ownerCount,
      });
      if (violation) throw memberRuleException(violation);
      if (target.role === newRole) return null;

      await tx.organizationMember.update({ where: { id: target.id }, data: { role: newRole } });
      await this.audit.record(
        {
          organizationId: membership.organizationId,
          actorUserId: actor.userId,
          action: 'member.role_changed',
          entityType: 'organization_member',
          entityId: target.id,
          before: { userId: target.userId, role: target.role },
          after: { userId: target.userId, role: newRole },
        },
        tx,
      );
      return { userId: target.userId, previousRole: target.role };
    });
    if (change && change.userId !== actor.userId) {
      await this.notifications.notify([
        {
          userId: change.userId,
          organizationId: membership.organizationId,
          type: 'ROLE_CHANGED',
          params: {
            role: newRole,
            previousRole: change.previousRole,
            actor: await this.notifications.userName(actor.userId),
          },
          link: `/o/${membership.organizationId}/dashboard`,
        },
      ]);
    }
    const members = await this.list(membership.organizationId);
    const updated = members.find((m) => m.id === memberId);
    if (!updated) throw memberNotFound();
    return updated;
  }

  /** Retire un membre, ou permet à l'utilisateur de quitter l'organisation (memberId = le sien). */
  async remove(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    memberId: string,
  ): Promise<void> {
    const removed = await this.prisma.$transaction(async (tx) => {
      const target = await this.findInOrganization(tx, membership.organizationId, memberId);
      const ownerCount = await this.lockOwners(tx, membership.organizationId);
      const isSelf = target.userId === actor.userId;
      const violation = checkRemoval({
        actorRole: membership.role,
        targetRole: target.role,
        ownerCount,
        isSelf,
      });
      if (violation) throw memberRuleException(violation);

      await tx.organizationMember.delete({ where: { id: target.id } });
      await this.audit.record(
        {
          organizationId: membership.organizationId,
          actorUserId: actor.userId,
          action: isSelf ? 'member.left' : 'member.removed',
          entityType: 'organization_member',
          entityId: target.id,
          before: { userId: target.userId, role: target.role },
        },
        tx,
      );
      return isSelf ? null : target.userId;
    });
    if (removed) {
      // Notification personnelle : l'ancien membre n'a plus accès à l'organisation.
      const org = await this.prisma.organization.findUniqueOrThrow({
        where: { id: membership.organizationId },
        select: { legalName: true, tradeName: true },
      });
      await this.notifications.notify([
        {
          userId: removed,
          organizationId: null,
          type: 'MEMBER_REMOVED',
          params: {
            organization: org.tradeName ?? org.legalName,
            actor: await this.notifications.userName(actor.userId),
          },
        },
      ]);
    }
  }

  private async findInOrganization(
    tx: Prisma.TransactionClient,
    organizationId: string,
    memberId: string,
  ) {
    // Recherche toujours bornée à l'organisation de l'URL : un identifiant d'une autre
    // organisation donne 404.
    const target = await tx.organizationMember.findFirst({
      where: { id: memberId, organizationId },
    });
    if (!target) throw memberNotFound();
    return target;
  }

  /**
   * Verrouille les lignes Owner de l'organisation jusqu'à la fin de la transaction, pour que deux
   * opérations simultanées ne puissent pas retirer les deux derniers Owners.
   */
  private async lockOwners(tx: Prisma.TransactionClient, organizationId: string): Promise<number> {
    const owners = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM organization_members
      WHERE organization_id = ${organizationId}::uuid AND role = 'OWNER'
      FOR UPDATE`;
    return owners.length;
  }
}
