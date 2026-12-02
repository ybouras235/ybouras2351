import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { type OrganizationDto, Permission } from '@financepilot/contracts';
import JSZip from 'jszip';
import {
  type AuthenticatedUser,
  type CurrentMembershipContext,
} from '../../common/auth/decorators';
import { AppException } from '../../common/errors/app-exception';
import { APP_CONFIG } from '../../config/config.module';
import { type Env } from '../../config/env.schema';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { PasswordService } from '../auth/password.service';
import { NotificationsService } from '../notifications/notifications.service';
import { OrganizationsService } from '../organizations/organizations.service';
import { purgeOrganization } from './organization-purge';

export interface OrganizationExport {
  fileName: string;
  content: Buffer;
}

const README = `FinancePilot — export complet des données de l'organisation
================================================================

Chaque fichier JSON contient une table : montants en chaînes décimales exactes, dates au
format ISO 8601. Les mots de passe, sessions et jetons ne sont jamais exportés.

FinancePilot — full export of the organization's data. Each JSON file holds one table:
amounts as exact decimal strings, dates in ISO 8601. Passwords, sessions and tokens are
never exported.
`;

const displayName = (org: { legalName: string; tradeName: string | null }) =>
  org.tradeName ?? org.legalName;

const normalize = (value: string) => value.trim().toLocaleLowerCase('fr').replace(/\s+/g, ' ');

/**
 * Export et suppression des données d'une organisation (CDC §9).
 * - export : archive ZIP de toutes les tables de l'organisation ;
 * - suppression : programmée après un délai de grâce (ORG_DELETION_GRACE_DAYS), annulable par
 *   un propriétaire, puis effacement définitif par la tâche de maintenance quotidienne.
 */
@Injectable()
export class OrganizationDataService {
  private readonly logger = new Logger(OrganizationDataService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly passwords: PasswordService,
    private readonly notifications: NotificationsService,
    private readonly organizations: OrganizationsService,
    @Inject(APP_CONFIG) private readonly config: Env,
  ) {}

  async export(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
  ): Promise<OrganizationExport> {
    const organizationId = membership.organizationId;
    const where = { organizationId };
    const orderBy = { id: 'asc' as const };
    const p = this.prisma;
    const [
      organization,
      members,
      invitations,
      accounts,
      categories,
      exchangeRates,
      counterparties,
      documents,
      payments,
      transactions,
      budgets,
      budgetLines,
      importBatches,
      auditLogs,
    ] = await Promise.all([
      p.organization.findUniqueOrThrow({ where: { id: organizationId } }),
      p.organizationMember.findMany({
        where,
        orderBy,
        select: {
          role: true,
          createdAt: true,
          user: { select: { id: true, fullName: true, email: true } },
        },
      }),
      p.invitation.findMany({ where, orderBy, omit: { tokenHash: true } }),
      p.financialAccount.findMany({ where, orderBy }),
      p.category.findMany({ where, orderBy }),
      p.exchangeRate.findMany({ where, orderBy }),
      p.counterparty.findMany({ where, orderBy }),
      p.document.findMany({ where, orderBy }),
      p.payment.findMany({ where, orderBy }),
      p.transaction.findMany({ where, orderBy }),
      p.budget.findMany({ where, orderBy }),
      p.budgetLine.findMany({ where, orderBy }),
      p.importBatch.findMany({ where, orderBy }),
      p.auditLog.findMany({ where, orderBy }),
    ]);

    const exportedAt = new Date();
    const zip = new JSZip();
    const add = (name: string, data: unknown) =>
      zip.file(`${name}.json`, `${JSON.stringify(data, null, 2)}\n`);
    zip.file('LISEZMOI.txt', README);
    add('export', {
      format: 'financepilot-organization-export',
      version: 1,
      exportedAt: exportedAt.toISOString(),
      organizationId,
    });
    add('organisation', organization);
    add(
      'membres',
      members.map((m) => ({ ...m.user, role: m.role, joinedAt: m.createdAt })),
    );
    add('invitations', invitations);
    add('comptes', accounts);
    add('categories', categories);
    add('taux-de-change', exchangeRates);
    add('tiers', counterparties);
    add('documents', documents);
    add('paiements', payments);
    add('transactions', transactions);
    add('budgets', budgets);
    add('lignes-budgetaires', budgetLines);
    add('imports', importBatches);
    add('journal-audit', auditLogs);

    const content = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    await this.audit.record({
      organizationId,
      actorUserId: actor.userId,
      action: 'organization.exported',
      entityType: 'organization',
      entityId: organizationId,
      after: { bytes: content.length, transactions: transactions.length },
    });
    const actorName = await this.notifications.userName(actor.userId);
    await this.notifications.notify(
      (
        await this.notifications.recipients(organizationId, Permission.ORG_EXPORT, actor.userId)
      ).map((userId) => ({
        userId,
        organizationId,
        type: 'DATA_EXPORTED' as const,
        params: { actor: actorName },
        link: `/o/${organizationId}/settings/audit`,
      })),
    );

    const date = exportedAt.toISOString().slice(0, 10);
    return { fileName: `financepilot-export-${date}.zip`, content };
  }

  async scheduleDeletion(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    input: { confirmName: string; password: string },
  ): Promise<OrganizationDto> {
    const organizationId = membership.organizationId;
    const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: organizationId } });
    if (org.deletionScheduledFor) {
      throw new AppException(
        'DELETION_ALREADY_SCHEDULED',
        'La suppression de cette organisation est déjà programmée',
        HttpStatus.CONFLICT,
      );
    }
    const names = [org.legalName, org.tradeName].filter((n): n is string => !!n).map(normalize);
    if (!names.includes(normalize(input.confirmName))) {
      throw new AppException(
        'CONFIRMATION_MISMATCH',
        'Le nom saisi ne correspond pas à celui de l’organisation',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: actor.userId },
      select: { passwordHash: true },
    });
    if (!(await this.passwords.verify(user.passwordHash, input.password))) {
      throw new AppException(
        'INVALID_PASSWORD',
        'Mot de passe incorrect',
        HttpStatus.UNPROCESSABLE_ENTITY,
      );
    }

    const scheduledFor = new Date(Date.now() + this.config.ORG_DELETION_GRACE_DAYS * 86_400_000);
    await this.prisma.$transaction(async (tx) => {
      // Garde contre deux demandes simultanées.
      const updated = await tx.organization.updateMany({
        where: { id: organizationId, deletionScheduledFor: null },
        data: { deletionScheduledFor: scheduledFor, deletionRequestedById: actor.userId },
      });
      if (updated.count !== 1) {
        throw new AppException(
          'DELETION_ALREADY_SCHEDULED',
          'La suppression de cette organisation est déjà programmée',
          HttpStatus.CONFLICT,
        );
      }
      await this.audit.record(
        {
          organizationId,
          actorUserId: actor.userId,
          action: 'organization.deletion_scheduled',
          entityType: 'organization',
          entityId: organizationId,
          after: { deletionScheduledFor: scheduledFor.toISOString() },
        },
        tx,
      );
    });
    const actorName = await this.notifications.userName(actor.userId);
    await this.notifyAll(organizationId, (organization) => ({
      type: 'ORG_DELETION_SCHEDULED' as const,
      params: { organization, date: scheduledFor.toISOString(), actor: actorName },
    }));
    return this.organizations.get(membership);
  }

  async cancelDeletion(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
  ): Promise<OrganizationDto> {
    const organizationId = membership.organizationId;
    await this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.findUniqueOrThrow({ where: { id: organizationId } });
      if (!org.deletionScheduledFor) {
        throw new AppException(
          'DELETION_NOT_SCHEDULED',
          'Aucune suppression n’est programmée pour cette organisation',
          HttpStatus.CONFLICT,
        );
      }
      await tx.organization.update({
        where: { id: organizationId },
        data: { deletionScheduledFor: null, deletionRequestedById: null },
      });
      await this.audit.record(
        {
          organizationId,
          actorUserId: actor.userId,
          action: 'organization.deletion_cancelled',
          entityType: 'organization',
          entityId: organizationId,
          before: { deletionScheduledFor: org.deletionScheduledFor.toISOString() },
        },
        tx,
      );
    });
    const actorName = await this.notifications.userName(actor.userId);
    await this.notifyAll(organizationId, (organization) => ({
      type: 'ORG_DELETION_CANCELLED' as const,
      params: { organization, actor: actorName },
    }));
    return this.organizations.get(membership);
  }

  /** Efface les organisations dont la date de suppression est atteinte (tâche quotidienne). */
  async purgeDue(now: Date = new Date()): Promise<number> {
    const due = await this.prisma.organization.findMany({
      where: { deletionScheduledFor: { lte: now } },
      select: { id: true },
    });
    let purged = 0;
    for (const { id } of due) {
      try {
        const counts = await this.prisma.$transaction(
          async (tx) => {
            // Revérifie dans la transaction : une annulation de dernière minute l'emporte.
            const still = await tx.organization.findFirst({
              where: { id, deletionScheduledFor: { lte: now } },
              select: { id: true },
            });
            if (!still) return null;
            const result = await purgeOrganization(tx, id);
            // Trace minimale, hors organisation : identifiant et volumes, aucune donnée.
            await this.audit.record(
              {
                organizationId: null,
                action: 'organization.purged',
                entityType: 'organization',
                entityId: id,
                after: result,
              },
              tx,
            );
            return result;
          },
          { timeout: 120_000 },
        );
        if (counts) {
          purged += 1;
          this.logger.log({ organizationId: id, counts }, 'Organisation supprimée définitivement');
        }
      } catch (error) {
        this.logger.error(
          { organizationId: id, reason: error instanceof Error ? error.message : String(error) },
          'Échec de la suppression définitive d’une organisation',
        );
      }
    }
    return purged;
  }

  private async notifyAll(
    organizationId: string,
    build: (organizationName: string) =>
      | {
          type: 'ORG_DELETION_SCHEDULED';
          params: { organization: string; date: string; actor: string };
        }
      | { type: 'ORG_DELETION_CANCELLED'; params: { organization: string; actor: string } },
  ): Promise<void> {
    const org = await this.prisma.organization.findUniqueOrThrow({ where: { id: organizationId } });
    const event = build(displayName(org));
    const userIds = await this.notifications.recipients(organizationId, null);
    await this.notifications.notify(
      userIds.map((userId) => ({
        ...event,
        userId,
        organizationId,
        link: `/o/${organizationId}/settings/data`,
      })),
    );
  }
}
