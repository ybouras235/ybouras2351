import { HttpStatus, Injectable } from '@nestjs/common';
import { type createExchangeRateSchema, type ExchangeRateDto } from '@financepilot/contracts';
import { type ExchangeRate } from '@prisma/client';
import { type z } from 'zod';
import {
  type AuthenticatedUser,
  type CurrentMembershipContext,
} from '../../common/auth/decorators';
import { fromBusinessDate, toBusinessDate } from '../../common/dates/business-date';
import { AppException } from '../../common/errors/app-exception';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

type CreateInput = z.output<typeof createExchangeRateSchema>;

export function toExchangeRateDto(rate: ExchangeRate): ExchangeRateDto {
  return {
    id: rate.id,
    currency: rate.currency,
    baseCurrency: rate.baseCurrency,
    rate: rate.rate.toFixed(8),
    rateDate: toBusinessDate(rate.rateDate),
    source: 'MANUAL',
    createdAt: rate.createdAt.toISOString(),
  };
}

@Injectable()
export class ExchangeRatesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(organizationId: string): Promise<ExchangeRateDto[]> {
    const { baseCurrency } = await this.organization(organizationId);
    const rates = await this.prisma.exchangeRate.findMany({
      where: { organizationId, baseCurrency },
      orderBy: [{ rateDate: 'desc' }, { currency: 'asc' }],
    });
    return rates.map(toExchangeRateDto);
  }

  /** Enregistre un taux ; un taux existant pour la même devise et la même date est remplacé. */
  async upsert(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    input: CreateInput,
  ): Promise<ExchangeRateDto> {
    const { baseCurrency } = await this.organization(membership.organizationId);
    if (input.currency === baseCurrency) {
      throw new AppException(
        'SAME_AS_BASE_CURRENCY',
        'Inutile de saisir un taux pour la devise de base',
        HttpStatus.BAD_REQUEST,
      );
    }
    const key = {
      organizationId: membership.organizationId,
      currency: input.currency,
      baseCurrency,
      rateDate: fromBusinessDate(input.rateDate),
    };
    return this.prisma.$transaction(async (tx) => {
      const before = await tx.exchangeRate.findUnique({
        where: { organizationId_currency_baseCurrency_rateDate: key },
      });
      const saved = await tx.exchangeRate.upsert({
        where: { organizationId_currency_baseCurrency_rateDate: key },
        create: { ...key, rate: input.rate, createdById: actor.userId },
        update: { rate: input.rate, createdById: actor.userId },
      });
      await this.audit.record(
        {
          organizationId: membership.organizationId,
          actorUserId: actor.userId,
          action: before ? 'exchange_rate.updated' : 'exchange_rate.created',
          entityType: 'exchange_rate',
          entityId: saved.id,
          ...(before ? { before: { rate: before.rate.toFixed(8) } } : {}),
          after: {
            currency: saved.currency,
            rate: saved.rate.toFixed(8),
            rateDate: input.rateDate,
          },
        },
        tx,
      );
      return toExchangeRateDto(saved);
    });
  }

  async remove(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    rateId: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const rate = await tx.exchangeRate.findFirst({
        where: { id: rateId, organizationId: membership.organizationId },
      });
      if (!rate) {
        throw new AppException(
          'EXCHANGE_RATE_NOT_FOUND',
          'Taux de change introuvable',
          HttpStatus.NOT_FOUND,
        );
      }
      await tx.exchangeRate.delete({ where: { id: rate.id } });
      await this.audit.record(
        {
          organizationId: membership.organizationId,
          actorUserId: actor.userId,
          action: 'exchange_rate.deleted',
          entityType: 'exchange_rate',
          entityId: rate.id,
          before: {
            currency: rate.currency,
            rate: rate.rate.toFixed(8),
            rateDate: toBusinessDate(rate.rateDate),
          },
        },
        tx,
      );
    });
  }

  /** Dernier taux connu à une date donnée (incluse), pour chaque devise. */
  async latestRates(
    organizationId: string,
    baseCurrency: string,
    asOf: string,
  ): Promise<Map<string, { rate: string; rateDate: string }>> {
    const rates = await this.prisma.exchangeRate.findMany({
      where: { organizationId, baseCurrency, rateDate: { lte: fromBusinessDate(asOf) } },
      orderBy: [{ currency: 'asc' }, { rateDate: 'desc' }],
      distinct: ['currency'],
    });
    return new Map(
      rates.map((rate) => [
        rate.currency,
        { rate: rate.rate.toFixed(8), rateDate: toBusinessDate(rate.rateDate) },
      ]),
    );
  }

  private organization(organizationId: string) {
    return this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { baseCurrency: true, timezone: true },
    });
  }
}
