import { type DocumentDto, type PaymentDto } from '@financepilot/contracts';
import { Money } from '@financepilot/money';
import { type Prisma } from '@prisma/client';
import { toBusinessDate } from '../../common/dates/business-date';
import { documentStatus } from './domain/document-rules';

export const documentInclude = {
  counterparty: { select: { id: true, name: true } },
  category: { select: { id: true, name: true, color: true } },
} as const satisfies Prisma.DocumentInclude;

export const documentDetailInclude = {
  ...documentInclude,
  payments: {
    orderBy: { createdAt: 'asc' },
    include: {
      transaction: {
        select: {
          id: true,
          status: true,
          date: true,
          account: { select: { id: true, name: true } },
        },
      },
    },
  },
} as const satisfies Prisma.DocumentInclude;

type DocumentRow = Prisma.DocumentGetPayload<{ include: typeof documentInclude }>;
type DocumentDetailRow = Prisma.DocumentGetPayload<{ include: typeof documentDetailInclude }>;

export function toDocumentDto(
  document: DocumentRow | DocumentDetailRow,
  today: string,
): DocumentDto {
  const money = (value: Prisma.Decimal) => Money.of(value.toFixed(4), document.currency);
  const total = money(document.total);
  const paid = money(document.paidAmount);
  const computed = documentStatus({
    lifecycle: document.lifecycle,
    total,
    paid,
    dueDate: toBusinessDate(document.dueDate),
    today,
  });
  const dto: DocumentDto = {
    id: document.id,
    kind: document.kind,
    reference: document.reference,
    counterparty: document.counterparty,
    issueDate: toBusinessDate(document.issueDate),
    dueDate: toBusinessDate(document.dueDate),
    currency: document.currency,
    subtotal: money(document.subtotal).toString(),
    taxRate: document.taxRate.toFixed(2).replace(/\.?0+$/, ''),
    taxAmount: money(document.taxAmount).toString(),
    total: total.toString(),
    paidAmount: paid.toString(),
    remaining: computed.remaining.toString(),
    category: document.category,
    description: document.description,
    lifecycle: document.lifecycle,
    status: computed.status,
    overdueDays: computed.overdueDays,
    cancelReason: document.cancelReason,
    version: document.version,
    createdAt: document.createdAt.toISOString(),
  };
  if ('payments' in document) {
    dto.payments = document.payments.map((payment): PaymentDto => ({
      id: payment.id,
      date: toBusinessDate(payment.transaction.date),
      amount: money(payment.amount).toString(),
      transaction: {
        id: payment.transaction.id,
        status: payment.transaction.status,
        account: payment.transaction.account,
      },
    }));
  }
  return dto;
}

export function auditableDocument(document: {
  counterpartyId: string | null;
  reference: string | null;
  issueDate: Date;
  dueDate: Date;
  currency: string;
  subtotal: Prisma.Decimal;
  taxRate: Prisma.Decimal;
  total: Prisma.Decimal;
  categoryId: string | null;
  description: string | null;
  lifecycle: string;
}): Record<string, unknown> {
  return {
    counterpartyId: document.counterpartyId,
    reference: document.reference,
    issueDate: toBusinessDate(document.issueDate),
    dueDate: toBusinessDate(document.dueDate),
    currency: document.currency,
    subtotal: document.subtotal.toFixed(4),
    taxRate: document.taxRate.toFixed(2),
    total: document.total.toFixed(4),
    categoryId: document.categoryId,
    description: document.description,
    lifecycle: document.lifecycle,
  };
}
