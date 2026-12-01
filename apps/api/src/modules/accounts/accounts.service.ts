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
import { computeBalance } from './domain/balance';
import { computeTreasury } from './domain/treasury';

type CreateInput = z.output<typeof createFinancialAccountSchema>;
type UpdateInput = z.output<typeof updateFinancialAccountSchema>;

const accountNotFound = () =>
  new AppException('ACCOUNT_NOT_FOUND', 'Compte financier introuvable', HttpStatus.NOT_FOUND);
const nameTaken = () =>
  new AppException('ACCOUNT_NAME_TAKEN', 'Un compte porte déjà ce nom', HttpStatus.CONFLICT);

/** Activité d'un compte, calculée en base : totaux validés et présence d'écritures. */
export interface AccountActivity {
  totalIn: string;
  totalOut: string;
  /** Nombre d'écritures non annulées (brouillons compris). */
  activeCount: number;
  /** Date de la première écriture non annulée. */
  firstDate: string | null;
}

const NO_ACTIVITY: AccountActivity = {
  totalIn: '0',
  totalOut: '0',
  activeCount: 0,
  firstDate: null,
};

function balanceOf(account: FinancialAccount, activity: AccountActivity): Money {
  return computeBalance({
    currency: account.currency,
    openingBalance: account.openingBalance.toFixed(4),
    totalIn: activity.totalIn,
    totalOut: activity.totalOut,
  });
}

export function toAccountDto(
  account: FinancialAccount,
  activity: AccountActivity = NO_ACTIVITY,
): FinancialAccountDto {
  return {
    id: account.id,
    name: account.name,
    type: account.type,
    institution: account.institution,
    currency: account.currency,
    openingBalance: Money.of(account.openingBalance.toFixed(4), account.currency).toString(),
    openingBalanceDate: toBusinessDate(account.openingBalanceDate),
    balance: balanceOf(account, activity).toString(),
    hasTransactions: activity.activeCount > 0,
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
    const [accounts, activity] = await Promise.all([
      this.prisma.financialAccount.findMany({
        where: { organizationId },
        orderBy: [{ isActive: 'desc' }, { name: 'asc' }],
      }),
      this.activity(organizationId),
    ]);
    return accounts.map((account) => toAccountDto(account, activity.get(account.id)));
  }

  async get(organizationId: string, accountId: string): Promise<FinancialAccountDto> {
    const [account, activity] = await Promise.all([
      this.find(this.prisma, organizationId, accountId),
      this.activity(organizationId),
    ]);
    return toAccountDto(account, activity.get(account.id));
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
        const activity =
          (await this.activity(membership.organizationId, tx)).get(before.id) ?? NO_ACTIVITY;
        // Les écritures existantes sont exprimées dans la devise du compte et datées après son solde initial.
        if (
          input.currency !== undefined &&
          input.currency !== before.currency &&
          activity.activeCount > 0
        ) {
          throw new AppException(
            'ACCOUNT_CURRENCY_LOCKED',
            'La devise d’un compte qui a des transactions ne peut plus changer',
            HttpStatus.CONFLICT,
          );
        }
        if (
          openingBalanceDate !== undefined &&
          activity.firstDate !== null &&
          openingBalanceDate > activity.firstDate
        ) {
          throw new AppException(
            'OPENING_DATE_AFTER_TRANSACTIONS',
            `La date du solde initial ne peut pas dépasser la première transaction (${activity.firstDate})`,
            HttpStatus.CONFLICT,
          );
        }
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
        return toAccountDto(after, activity);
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
    const [accounts, rates, activity] = await Promise.all([
      this.prisma.financialAccount.findMany({ where: { organizationId, isActive: true } }),
      this.exchangeRates.latestRates(organizationId, organization.baseCurrency, asOf),
      this.activity(organizationId),
    ]);
    return computeTreasury({
      baseCurrency: organization.baseCurrency,
      asOf,
      accounts: accounts.map((account) => ({
        currency: account.currency,
        balance: balanceOf(account, activity.get(account.id) ?? NO_ACTIVITY).toStorageString(),
      })),
      rates,
    });
  }

  /**
   * Totaux par compte, calculés en base (SUM sur NUMERIC, exact) : écritures VALIDÉES datées
   * entre la date du solde initial et aujourd'hui (fuseau de l'organisation). Les brouillons et
   * les écritures annulées ne comptent jamais dans un solde.
   */
  private async activity(
    organizationId: string,
    client: Prisma.TransactionClient | PrismaService = this.prisma,
  ): Promise<Map<string, AccountActivity>> {
    const organization = await client.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { timezone: true },
    });
    const today = todayIn(organization.timezone);
    const rows = await client.$queryRaw<
      {
        accountId: string;
        totalIn: string;
        totalOut: string;
        activeCount: number;
        firstDate: Date | null;
      }[]
    >`
      SELECT t.account_id AS "accountId",
        COALESCE(SUM(t.amount) FILTER (WHERE t.status = 'VALIDATED' AND t.direction = 'IN'
          AND t.date >= a.opening_balance_date AND t.date <= ${today}::date), 0)::text AS "totalIn",
        COALESCE(SUM(t.amount) FILTER (WHERE t.status = 'VALIDATED' AND t.direction = 'OUT'
          AND t.date >= a.opening_balance_date AND t.date <= ${today}::date), 0)::text AS "totalOut",
        (COUNT(*) FILTER (WHERE t.status <> 'VOIDED'))::int AS "activeCount",
        MIN(t.date) FILTER (WHERE t.status <> 'VOIDED') AS "firstDate"
      FROM transactions t
      JOIN financial_accounts a ON a.organization_id = t.organization_id AND a.id = t.account_id
      WHERE t.organization_id = ${organizationId}::uuid
      GROUP BY t.account_id`;
    return new Map(
      rows.map((row) => [
        row.accountId,
        {
          totalIn: row.totalIn,
          totalOut: row.totalOut,
          activeCount: row.activeCount,
          firstDate: row.firstDate ? toBusinessDate(row.firstDate) : null,
        },
      ]),
    );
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
