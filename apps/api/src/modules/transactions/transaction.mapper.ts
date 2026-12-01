import { type TransactionDto } from '@financepilot/contracts';
import { Money } from '@financepilot/money';
import { type Prisma } from '@prisma/client';
import { toBusinessDate } from '../../common/dates/business-date';

export const transactionInclude = {
  account: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, color: true } },
} as const satisfies Prisma.TransactionInclude;

export type TransactionWithRelations = Prisma.TransactionGetPayload<{
  include: typeof transactionInclude;
}>;

export function toTransactionDto(
  transaction: TransactionWithRelations,
  counterpartAccount: { id: string; name: string } | null = null,
): TransactionDto {
  return {
    id: transaction.id,
    type: transaction.type,
    status: transaction.status,
    source: transaction.source,
    direction: transaction.direction,
    date: toBusinessDate(transaction.date),
    description: transaction.description,
    amount: Money.of(transaction.amount.toFixed(4), transaction.currency).toString(),
    currency: transaction.currency,
    account: transaction.account,
    category: transaction.category,
    externalRef: transaction.externalRef,
    transferGroupId: transaction.transferGroupId,
    counterpartAccount,
    voidReason: transaction.voidReason,
    validatedAt: transaction.validatedAt?.toISOString() ?? null,
    voidedAt: transaction.voidedAt?.toISOString() ?? null,
    version: transaction.version,
    createdAt: transaction.createdAt.toISOString(),
  };
}

/** Champs suivis dans le journal d'audit et l'historique d'une transaction. */
export function auditableTransaction(transaction: {
  accountId: string;
  date: Date;
  description: string;
  amount: Prisma.Decimal;
  direction: string;
  type: string;
  categoryId: string | null;
  externalRef: string | null;
  status: string;
}): Record<string, unknown> {
  return {
    accountId: transaction.accountId,
    date: toBusinessDate(transaction.date),
    description: transaction.description,
    amount: transaction.amount.toFixed(4),
    direction: transaction.direction,
    type: transaction.type,
    categoryId: transaction.categoryId,
    externalRef: transaction.externalRef,
    status: transaction.status,
  };
}
