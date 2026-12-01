import { type TransactionDto } from '@financepilot/contracts';
import { Money } from '@financepilot/money';
import { type Prisma } from '@prisma/client';
import { toBusinessDate } from '../../common/dates/business-date';

export const transactionInclude = {
  account: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, color: true } },
  counterparty: { select: { id: true, name: true } },
  payment: { select: { document: { select: { id: true, kind: true, reference: true } } } },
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
    importBatchId: transaction.importBatchId,
    direction: transaction.direction,
    date: toBusinessDate(transaction.date),
    description: transaction.description,
    amount: Money.of(transaction.amount.toFixed(4), transaction.currency).toString(),
    currency: transaction.currency,
    account: transaction.account,
    category: transaction.category,
    counterparty: transaction.counterparty,
    document: transaction.payment?.document ?? null,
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
  counterpartyId?: string | null;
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
    counterpartyId: transaction.counterpartyId ?? null,
    externalRef: transaction.externalRef,
    status: transaction.status,
  };
}
