import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type createOrganizationSchema,
  type OrganizationDto,
  type updateOrganizationSchema,
} from '@financepilot/contracts';
import { Prisma, Role } from '@prisma/client';
import { type z } from 'zod';
import {
  type AuthenticatedUser,
  type CurrentMembershipContext,
} from '../../common/auth/decorators';
import { AppException } from '../../common/errors/app-exception';
import { compact } from '../../common/utils/compact';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService, changedFields } from '../audit/audit.service';
import { seedSystemCategories } from '../categories/domain/seed-system-categories';
import {
  auditableOrganization,
  baseCurrencyUsage,
  isBaseCurrencyLocked,
  toOrganizationDto,
} from './organization.mapper';

type CreateInput = z.output<typeof createOrganizationSchema>;
type UpdateInput = z.output<typeof updateOrganizationSchema>;

const json = (value: unknown) =>
  value === null || value === undefined ? Prisma.JsonNull : (value as Prisma.InputJsonValue);

@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Crée une organisation ; son créateur en devient Owner. Exige une adresse email vérifiée. */
  async create(user: AuthenticatedUser, input: CreateInput): Promise<OrganizationDto> {
    if (!user.emailVerified) {
      throw new AppException(
        'EMAIL_NOT_VERIFIED',
        'Confirmez votre adresse email avant de créer une organisation',
        HttpStatus.FORBIDDEN,
      );
    }
    return this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          legalName: input.legalName,
          tradeName: input.tradeName ?? null,
          countryCode: input.countryCode,
          industry: input.industry ?? null,
          baseCurrency: input.baseCurrency,
          timezone: input.timezone,
          locale: input.locale,
          fiscalYearStartMonth: input.fiscalYearStartMonth,
          taxId: input.taxId ?? null,
          email: input.email ?? null,
          phone: input.phone ?? null,
          address: json(input.address),
          members: { create: { userId: user.userId, role: Role.OWNER } },
        },
      });
      await this.audit.record(
        {
          organizationId: org.id,
          actorUserId: user.userId,
          action: 'organization.created',
          entityType: 'organization',
          entityId: org.id,
          after: auditableOrganization(org) as Prisma.InputJsonValue,
        },
        tx,
      );
      await seedSystemCategories(tx, org.id, org.locale);
      return toOrganizationDto(org, Role.OWNER, false);
    });
  }

  async get(membership: CurrentMembershipContext): Promise<OrganizationDto> {
    const { _count, ...org } = await this.prisma.organization.findUniqueOrThrow({
      where: { id: membership.organizationId },
      include: baseCurrencyUsage,
    });
    return toOrganizationDto(org, membership.role, isBaseCurrencyLocked({ _count }));
  }

  async update(
    user: AuthenticatedUser,
    membership: CurrentMembershipContext,
    input: UpdateInput,
  ): Promise<OrganizationDto> {
    const { address, ...fields } = input;
    return this.prisma.$transaction(async (tx) => {
      const { _count, ...before } = await tx.organization.findUniqueOrThrow({
        where: { id: membership.organizationId },
        include: baseCurrencyUsage,
      });
      const locked = isBaseCurrencyLocked({ _count });
      // Tous les montants convertis dépendent de la devise de base : elle se fige dès qu'il existe
      // des données financières (comptes, taux de change).
      if (
        fields.baseCurrency !== undefined &&
        fields.baseCurrency !== before.baseCurrency &&
        locked
      ) {
        throw new AppException(
          'BASE_CURRENCY_LOCKED',
          'La devise de base ne peut plus être modifiée : des comptes ou des taux de change existent',
          HttpStatus.CONFLICT,
        );
      }
      const after = await tx.organization.update({
        where: { id: membership.organizationId },
        data: { ...compact(fields), ...(address !== undefined ? { address: json(address) } : {}) },
      });
      const diff = changedFields(auditableOrganization(before), auditableOrganization(after));
      if (diff) {
        await this.audit.record(
          {
            organizationId: after.id,
            actorUserId: user.userId,
            action: 'organization.updated',
            entityType: 'organization',
            entityId: after.id,
            before: diff.before as Prisma.InputJsonValue,
            after: diff.after as Prisma.InputJsonValue,
          },
          tx,
        );
      }
      return toOrganizationDto(after, membership.role, locked);
    });
  }
}
