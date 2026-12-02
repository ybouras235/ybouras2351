import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  type Locale,
  NOTIFICATION_EMAIL_POLICY,
  NOTIFICATION_TYPES,
  type NotificationDto,
  type NotificationListDto,
  type NotificationParams,
  type NotificationPreferenceDto,
  type NotificationType,
  type Permission,
  hasPermission,
  wantsEmail,
} from '@financepilot/contracts';
import { type Notification, Prisma } from '@prisma/client';
import { AppException } from '../../common/errors/app-exception';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { renderNotification } from './domain/notification-texts';

/** Notification à créer. `dedupeKey` : une même alerte n'est jamais créée deux fois. */
export type NotifyInput = {
  [T in NotificationType]: {
    userId: string;
    organizationId: string | null;
    type: T;
    params: NotificationParams[T];
    link?: string | null;
    dedupeKey?: string | null;
  };
}[NotificationType];

const notificationNotFound = () =>
  new AppException('NOTIFICATION_NOT_FOUND', 'Notification introuvable', HttpStatus.NOT_FOUND);

/**
 * Notifications de l'application (CDC §4.18) : création dédupliquée, emails selon les
 * préférences, lecture. Un utilisateur ne voit que ses notifications personnelles et celles des
 * organisations dont il est encore membre.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
  ) {}

  /**
   * Crée les notifications (les doublons sont ignorés) et envoie les emails correspondants :
   * un seul email par destinataire et par appel. Ne lève jamais d'exception : une notification
   * manquée ne doit pas faire échouer l'action qui l'a déclenchée.
   */
  async notify(inputs: readonly NotifyInput[]): Promise<number> {
    if (inputs.length === 0) return 0;
    try {
      const created = await this.prisma.notification.createManyAndReturn({
        data: inputs.map((input) => ({
          userId: input.userId,
          organizationId: input.organizationId,
          type: input.type,
          params: input.params as unknown as Prisma.InputJsonValue,
          link: input.link ?? null,
          dedupeKey: input.dedupeKey ?? null,
        })),
        skipDuplicates: true,
      });
      await this.sendEmails(created);
      return created.length;
    } catch (error) {
      this.logger.error(
        { reason: error instanceof Error ? error.message : String(error), count: inputs.length },
        'Échec de création des notifications',
      );
      return 0;
    }
  }

  /** Nom affiché d'un utilisateur (auteur d'une action, dans le texte des notifications). */
  async userName(userId: string): Promise<string> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { fullName: true },
    });
    return user?.fullName ?? '';
  }

  /** Membres d'une organisation qui disposent d'une permission (destinataires d'une alerte). */
  async recipients(
    organizationId: string,
    permission: Permission | null,
    exceptUserId?: string,
  ): Promise<string[]> {
    const members = await this.prisma.organizationMember.findMany({
      where: { organizationId },
      select: { userId: true, role: true },
    });
    return members
      .filter((m) => m.userId !== exceptUserId)
      .filter((m) => permission === null || hasPermission(m.role, permission))
      .map((m) => m.userId);
  }

  async list(
    userId: string,
    query: { unread: boolean; cursor?: string | undefined; limit: number },
  ): Promise<NotificationListDto> {
    const rows = await this.prisma.notification.findMany({
      where: {
        ...this.visibleTo(userId),
        ...(query.unread ? { readAt: null } : {}),
        // Identifiants UUID v7 : l'ordre des identifiants suit l'ordre de création.
        ...(query.cursor ? { id: { lt: query.cursor } } : {}),
      },
      include: { organization: { select: { id: true, legalName: true, tradeName: true } } },
      orderBy: { id: 'desc' },
      take: query.limit + 1,
    });
    const page = rows.slice(0, query.limit);
    return {
      items: page.map((row) => this.toDto(row)),
      nextCursor: rows.length > query.limit ? (page.at(-1)?.id ?? null) : null,
      unreadCount: await this.unreadCount(userId),
    };
  }

  unreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { ...this.visibleTo(userId), readAt: null } });
  }

  async markRead(userId: string, id: string): Promise<void> {
    const updated = await this.prisma.notification.updateMany({
      where: { id, ...this.visibleTo(userId) },
      data: { readAt: new Date() },
    });
    if (updated.count === 0) throw notificationNotFound();
  }

  async markAllRead(userId: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { ...this.visibleTo(userId), readAt: null },
      data: { readAt: new Date() },
    });
  }

  async preferences(userId: string): Promise<NotificationPreferenceDto[]> {
    const saved = await this.prisma.notificationPreference.findMany({ where: { userId } });
    const choice = new Map(saved.map((p) => [p.type, p.email]));
    return NOTIFICATION_TYPES.map((type) => ({
      type,
      policy: NOTIFICATION_EMAIL_POLICY[type],
      email: wantsEmail(type, choice.get(type)),
    }));
  }

  async updatePreferences(
    userId: string,
    preferences: readonly { type: NotificationType; email: boolean }[],
  ): Promise<NotificationPreferenceDto[]> {
    // Les types non modifiables (toujours / jamais par email) sont ignorés.
    const editable = preferences.filter((p) => {
      const policy = NOTIFICATION_EMAIL_POLICY[p.type];
      return policy === 'on' || policy === 'off';
    });
    await this.prisma.$transaction(
      editable.map((p) =>
        this.prisma.notificationPreference.upsert({
          where: { userId_type: { userId, type: p.type } },
          create: { userId, type: p.type, email: p.email },
          update: { email: p.email },
        }),
      ),
    );
    return this.preferences(userId);
  }

  private visibleTo(userId: string): Prisma.NotificationWhereInput {
    return {
      userId,
      OR: [
        { organizationId: null },
        { organization: { archivedAt: null, members: { some: { userId } } } },
      ],
    };
  }

  private toDto(
    row: Notification & {
      organization: { id: string; legalName: string; tradeName: string | null } | null;
    },
  ): NotificationDto {
    return {
      id: row.id,
      type: row.type,
      params: row.params,
      link: row.link,
      organization: row.organization
        ? {
            id: row.organization.id,
            name: row.organization.tradeName ?? row.organization.legalName,
          }
        : null,
      readAt: row.readAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
    } as NotificationDto;
  }

  /** Un email par destinataire et par organisation, limité aux types qu'il veut recevoir. */
  private async sendEmails(created: readonly Notification[]): Promise<void> {
    if (created.length === 0) return;
    const userIds = [...new Set(created.map((n) => n.userId))];
    const [users, prefs, orgs] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: userIds } },
        select: { id: true, email: true, fullName: true, locale: true },
      }),
      this.prisma.notificationPreference.findMany({ where: { userId: { in: userIds } } }),
      this.prisma.organization.findMany({
        where: { id: { in: [...new Set(created.flatMap((n) => n.organizationId ?? []))] } },
        select: { id: true, legalName: true, tradeName: true },
      }),
    ]);
    const choice = new Map(prefs.map((p) => [`${p.userId}:${p.type}`, p.email]));
    const orgName = new Map(orgs.map((o) => [o.id, o.tradeName ?? o.legalName]));

    const groups = new Map<string, Notification[]>();
    for (const n of created) {
      if (!wantsEmail(n.type, choice.get(`${n.userId}:${n.type}`))) continue;
      const key = `${n.userId}:${n.organizationId ?? ''}`;
      groups.set(key, [...(groups.get(key) ?? []), n]);
    }

    for (const list of groups.values()) {
      const first = list[0];
      const user = users.find((u) => u.id === first?.userId);
      if (!first || !user) continue;
      const locale: Locale = user.locale;
      await this.mail.send({
        template: 'notifications',
        to: user.email,
        locale,
        params: {
          fullName: user.fullName,
          organizationName: first.organizationId
            ? (orgName.get(first.organizationId) ?? null)
            : null,
          items: list.map((n) => ({
            ...renderNotification(locale, n.type, n.params as never),
            link: n.link ? this.mail.page(locale, n.link) : null,
          })),
          settingsLink: this.mail.page(locale, '/notifications'),
        },
      });
      await this.prisma.notification.updateMany({
        where: { id: { in: list.map((n) => n.id) } },
        data: { emailedAt: new Date() },
      });
    }
  }
}
