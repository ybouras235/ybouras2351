import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type createFinancialAccountSchema,
  type FinancialAccountDto,
  type TreasurySummaryDto,
  type updateFinancialAccountSchema,
} from '@financepilot/contracts';
import { Money } from '@financepilot/money';
import { type FinancialAccount, type Prisma } from '@prisma/client';
import { type z } from 'zod';
import {
  type AuthenticatedUser,
  type CurrentMembershipContext,
} from '../../common/auth/decorators';
import { fromBusinessDate, toBusinessDate, todayIn } from '../../common/dates/business-date';
import { AppException } from '../../common/errors/app-exception';
import { isUniqueViolation } from '../../common/errors/prisma-errors';
import { compact } from '../../common/utils/compact';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService, changedFields } from '../audit/audit.service';
import { ExchangeRatesService } from '../exchange-rates/exchange-rates.service';
import { computeTreasury } from './domain/treasury';

type CreateInput = z.output<typeof createFinancialAccountSchema>;
type UpdateInput = z.output<typeof updateFinancialAccountSchema>;

const accountNotFound = () =>
  new AppException('ACCOUNT_NOT_FOUND', 'Compte financier introuvable', HttpStatus.NOT_FOUND);
const nameTaken = () =>
  new AppException('ACCOUNT_NAME_TAKEN', 'Un compte porte déjà ce nom', HttpStatus.CONFLICT);

/**
 * Solde courant d'un compte. Tant qu'aucune transaction n'existe (Sprint 3), il est égal au
 * solde initial ; la formule complète est : solde initial + entrées − sorties validées.
 */
function balanceOf(account: FinancialAccount): Money {
  return Money.of(account.openingBalance.toFixed(4), account.currency);
}

export function toAccountDto(account: FinancialAccount): FinancialAccountDto {
  return {
    id: account.id,
    name: account.name,
    type: account.type,
    institution: account.institution,
    currency: account.currency,
    openingBalance: Money.of(account.openingBalance.toFixed(4), account.currency).toString(),
    openingBalanceDate: toBusinessDate(account.openingBalanceDate),
    balance: balanceOf(account).toString(),
    isActive: account.isActive,
    createdAt: account.createdAt.toISOString(),
  };
}

function auditable(account: FinancialAccount): Record<string, unknown> {
  return {
    name: account.name,
    type: account.type,
    institution: account.institution,
    currency: account.currency,
    openingBalance: account.openingBalance.toFixed(4),
    openingBalanceDate: toBusinessDate(account.openingBalanceDate),
    isActive: account.isActive,
  };
}

@Injectable()
export class AccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly exchangeRates: ExchangeRatesService,
  ) {}

  async list(organizationId: string): Promise<FinancialAccountDto[]> {
    const accounts = await this.prisma.financialAccount.findMany({
      where: { organizationId },
      orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
    });
    return accounts.map(toAccountDto);
  }

  async get(organizationId: string, accountId: string): Promise<FinancialAccountDto> {
    return toAccountDto(await this.find(this.prisma, organizationId, accountId));
  }

  async create(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    input: CreateInput,
  ): Promise<FinancialAccountDto> {
    // Valide le montant (précision, plage) avec la bibliothèque monétaire avant écriture.
    Money.of(input.openingBalance, input.currency);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const account = await tx.financialAccount.create({
          data: {
            organizationId: membership.organizationId,
            name: input.name,
            type: input.type,
            institution: input.institution ?? null,
            currency: input.currency,
            openingBalance: input.openingBalance,
            openingBalanceDate: fromBusinessDate(input.openingBalanceDate),
            isActive: input.isActive,
          },
        });
        await this.audit.record(
          {
            organizationId: membership.organizationId,
            actorUserId: actor.userId,
            action: 'account.created',
            entityType: 'financial_account',
            entityId: account.id,
            after: auditable(account) as Prisma.InputJsonValue,
          },
          tx,
        );
        return toAccountDto(account);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw nameTaken();
      throw error;
    }
  }

  async update(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    accountId: string,
    input: UpdateInput,
  ): Promise<FinancialAccountDto> {
    const { openingBalanceDate, ...fields } = input;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const before = await this.find(tx, membership.organizationId, accountId);
        Money.of(
          input.openingBalance ?? before.openingBalance.toFixed(4),
          input.currency ?? before.currency,
        );
        const after = await tx.financialAccount.update({
          where: { id: before.id },
          data: {
            ...compact(fields),
            ...(openingBalanceDate
              ? { openingBalanceDate: fromBusinessDate(openingBalanceDate) }
              : {}),
          },
        });
        const diff = changedFields(auditable(before), auditable(after));
        if (diff) {
          await this.audit.record(
            {
              organizationId: membership.organizationId,
              actorUserId: actor.userId,
              action: 'account.updated',
              entityType: 'financial_account',
              entityId: after.id,
              before: diff.before as Prisma.InputJsonValue,
              after: diff.after as Prisma.InputJsonValue,
            },
            tx,
          );
        }
        return toAccountDto(after);
      });
    } catch (error) {
      if (isUniqueViolation(error)) throw nameTaken();
      throw error;
    }
  }

  /** Trésorerie disponible : comptes actifs, convertis avec le dernier taux connu à ce jour. */
  async summary(organizationId: string): Promise<TreasurySummaryDto> {
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { baseCurrency: true, timezone: true },
    });
    const asOf = todayIn(organization.timezone);
    const [accounts, rates] = await Promise.all([
      this.prisma.financialAccount.findMany({ where: { organizationId, isActive: true } }),
      this.exchangeRates.latestRates(organizationId, organization.baseCurrency, asOf),
    ]);
    return computeTreasury({
      baseCurrency: organization.baseCurrency,
      asOf,
      accounts: accounts.map((account) => ({
        currency: account.currency,
        balance: balanceOf(account).toStorageString(),
      })),
      rates,
    });
  }

  private async find(
    tx: Prisma.TransactionClient | PrismaService,
    organizationId: string,
    accountId: string,
  ): Promise<FinancialAccount> {
    const account = await tx.financialAccount.findFirst({
      where: { id: accountId, organizationId },
    });
    if (!account) throw accountNotFound();
    return account;
  }
}
