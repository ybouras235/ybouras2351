import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type createInvitationSchema,
  type InvitationDto,
  type InvitationPreviewDto,
  type Locale,
  Permission,
} from '@financepilot/contracts';
import { type Prisma, type Role } from '@prisma/client';
import { type z } from 'zod';
import {
  type AuthenticatedUser,
  type CurrentMembershipContext,
} from '../../common/auth/decorators';
import { AppException } from '../../common/errors/app-exception';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { TokenService } from '../auth/token.service';
import { MailService } from '../mail/mail.service';
import { ROLE_LABELS } from '../mail/templates';
import { NotificationsService } from '../notifications/notifications.service';
import { memberRuleException } from './domain/member-errors';
import { checkInvitationRole } from './domain/member-rules';

export const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const invitationNotFound = () =>
  new AppException(
    'INVITATION_NOT_FOUND',
    'Invitation introuvable ou expirée',
    HttpStatus.NOT_FOUND,
  );

/** Invitation encore utilisable : ni acceptée, ni refusée, ni révoquée, ni expirée. */
const pendingWhere = (): Prisma.InvitationWhereInput => ({
  acceptedAt: null,
  declinedAt: null,
  revokedAt: null,
  expiresAt: { gt: new Date() },
});

@Injectable()
export class InvitationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tokens: TokenService,
    private readonly mail: MailService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async create(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    input: z.output<typeof createInvitationSchema>,
  ): Promise<InvitationDto> {
    const violation = checkInvitationRole(membership.role, input.role);
    if (violation) throw memberRuleException(violation);

    const alreadyMember = await this.prisma.organizationMember.findFirst({
      where: { organizationId: membership.organizationId, user: { email: input.email } },
    });
    if (alreadyMember) {
      throw new AppException(
        'ALREADY_MEMBER',
        'Cette personne est déjà membre',
        HttpStatus.CONFLICT,
      );
    }

    const token = this.tokens.generate();
    const { invitation, organization, inviter, invitee } = await this.prisma.$transaction(
      async (tx) => {
        // Une seule invitation active par adresse : la précédente est révoquée.
        await tx.invitation.updateMany({
          where: {
            organizationId: membership.organizationId,
            email: input.email,
            ...pendingWhere(),
          },
          data: { revokedAt: new Date() },
        });
        const created = await tx.invitation.create({
          data: {
            organizationId: membership.organizationId,
            email: input.email,
            role: input.role,
            tokenHash: this.tokens.hash(token),
            invitedById: actor.userId,
            expiresAt: new Date(Date.now() + INVITATION_TTL_MS),
          },
          include: { invitedBy: { select: { fullName: true } } },
        });
        await this.audit.record(
          {
            organizationId: membership.organizationId,
            actorUserId: actor.userId,
            action: 'invitation.created',
            entityType: 'invitation',
            entityId: created.id,
            after: { email: input.email, role: input.role },
          },
          tx,
        );
        return {
          invitation: created,
          organization: await tx.organization.findUniqueOrThrow({
            where: { id: membership.organizationId },
          }),
          inviter: created.invitedBy,
          invitee: await tx.user.findUnique({
            where: { email: input.email },
            select: { id: true, locale: true },
          }),
        };
      },
    );

    // Langue de l'invité s'il a déjà un compte, sinon celle de l'organisation.
    const locale: Locale = invitee?.locale ?? organization.locale;
    await this.mail.send({
      template: 'invitation',
      to: invitation.email,
      locale,
      params: {
        organizationName: organization.tradeName ?? organization.legalName,
        inviterName: inviter?.fullName ?? '',
        roleLabel: ROLE_LABELS[locale][invitation.role] ?? invitation.role,
        link: this.mail.link(locale, '/invitation', token),
      },
    });
    if (invitee) {
      // Déjà inscrit : l'invitation apparaît aussi dans ses notifications (sans le lien à jeton).
      await this.notifications.notify([
        {
          userId: invitee.id,
          organizationId: null,
          type: 'INVITATION_RECEIVED',
          params: {
            organization: organization.tradeName ?? organization.legalName,
            inviter: inviter?.fullName ?? '',
            role: invitation.role,
          },
          dedupeKey: `invitation:${invitation.id}`,
        },
      ]);
    }
    return this.toDto(invitation);
  }

  async listPending(organizationId: string): Promise<InvitationDto[]> {
    const invitations = await this.prisma.invitation.findMany({
      where: { organizationId, ...pendingWhere() },
      include: { invitedBy: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return invitations.map((invitation) => this.toDto(invitation));
  }

  async revoke(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    invitationId: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const result = await tx.invitation.updateMany({
        where: { id: invitationId, organizationId: membership.organizationId, ...pendingWhere() },
        data: { revokedAt: new Date() },
      });
      if (result.count === 0) throw invitationNotFound();
      await this.audit.record(
        {
          organizationId: membership.organizationId,
          actorUserId: actor.userId,
          action: 'invitation.revoked',
          entityType: 'invitation',
          entityId: invitationId,
        },
        tx,
      );
    });
  }

  /** Aperçu public : le détenteur du lien voit l'organisation et le rôle avant d'accepter. */
  async preview(token: string): Promise<InvitationPreviewDto> {
    const invitation = await this.findPending(this.prisma, token);
    return {
      organizationName: invitation.organization.tradeName ?? invitation.organization.legalName,
      email: invitation.email,
      role: invitation.role,
      invitedBy: invitation.invitedBy?.fullName ?? null,
      expiresAt: invitation.expiresAt.toISOString(),
    };
  }

  /**
   * Acceptation par un utilisateur connecté dont l'email correspond à l'invitation.
   * Recevoir le lien prouve la possession de l'adresse : l'email est marqué comme vérifié.
   */
  async accept(user: AuthenticatedUser, token: string): Promise<{ organizationId: string }> {
    const result = await this.prisma.$transaction(async (tx) => {
      const invitation = await this.findPending(tx, token);
      if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
        throw new AppException(
          'INVITATION_EMAIL_MISMATCH',
          'Cette invitation est destinée à une autre adresse email',
          HttpStatus.FORBIDDEN,
        );
      }
      const claimed = await tx.invitation.updateMany({
        where: { id: invitation.id, ...pendingWhere() },
        data: { acceptedAt: new Date() },
      });
      if (claimed.count !== 1) throw invitationNotFound();

      const existing = await tx.organizationMember.findUnique({
        where: {
          organizationId_userId: { organizationId: invitation.organizationId, userId: user.userId },
        },
      });
      let joined = false;
      if (!existing) {
        joined = true;
        const member = await tx.organizationMember.create({
          data: {
            organizationId: invitation.organizationId,
            userId: user.userId,
            role: invitation.role,
          },
        });
        await this.audit.record(
          {
            organizationId: invitation.organizationId,
            actorUserId: user.userId,
            action: 'invitation.accepted',
            entityType: 'organization_member',
            entityId: member.id,
            after: { userId: user.userId, role: invitation.role, invitationId: invitation.id },
          },
          tx,
        );
      }
      await tx.user.updateMany({
        where: { id: user.userId, emailVerifiedAt: null },
        data: { emailVerifiedAt: new Date() },
      });
      return { organizationId: invitation.organizationId, role: invitation.role, joined };
    });
    if (result.joined) {
      const name = await this.notifications.userName(user.userId);
      const managers = await this.notifications.recipients(
        result.organizationId,
        Permission.MEMBERS_MANAGE,
        user.userId,
      );
      await this.notifications.notify(
        managers.map((userId) => ({
          userId,
          organizationId: result.organizationId,
          type: 'MEMBER_JOINED' as const,
          params: { member: name, role: result.role },
          link: `/o/${result.organizationId}/settings/members`,
        })),
      );
    }
    return { organizationId: result.organizationId };
  }

  async decline(token: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const invitation = await this.findPending(tx, token);
      await tx.invitation.update({
        where: { id: invitation.id },
        data: { declinedAt: new Date() },
      });
      await this.audit.record(
        {
          organizationId: invitation.organizationId,
          action: 'invitation.declined',
          entityType: 'invitation',
          entityId: invitation.id,
        },
        tx,
      );
    });
  }

  private async findPending(tx: Prisma.TransactionClient | PrismaService, token: string) {
    const invitation = await tx.invitation.findFirst({
      where: {
        tokenHash: this.tokens.hash(token),
        ...pendingWhere(),
        organization: { archivedAt: null },
      },
      include: { organization: true, invitedBy: { select: { fullName: true } } },
    });
    if (!invitation) throw invitationNotFound();
    return invitation;
  }

  private toDto(invitation: {
    id: string;
    email: string;
    role: Role;
    expiresAt: Date;
    createdAt: Date;
    invitedBy: { fullName: string } | null;
  }): InvitationDto {
    return {
      id: invitation.id,
      email: invitation.email,
      role: invitation.role,
      invitedBy: invitation.invitedBy?.fullName ?? null,
      expiresAt: invitation.expiresAt.toISOString(),
      createdAt: invitation.createdAt.toISOString(),
    };
  }
}
