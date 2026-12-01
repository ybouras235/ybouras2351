import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type createDocumentSchema,
  type createPaymentSchema,
  type CurrencyAmountsDto,
  type DocumentDto,
  type DocumentKind,
  type DocumentListDto,
  type documentQuerySchema,
  hasPermission,
  Permission,
  type updateDocumentSchema,
} from '@financepilot/contracts';
import { computeDocumentTotals, Money, sum } from '@financepilot/money';
import { Prisma, type Document } from '@prisma/client';
import { type z } from 'zod';
import {
  type AuthenticatedUser,
  type CurrentMembershipContext,
} from '../../common/auth/decorators';
import { fromBusinessDate, toBusinessDate, todayIn } from '../../common/dates/business-date';
import { AppException } from '../../common/errors/app-exception';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService, changedFields } from '../audit/audit.service';
import { computeDedupHash } from '../transactions/domain/dedup-hash';
import { checkAccount } from '../transactions/domain/transaction-rules';
import {
  auditableDocument,
  documentDetailInclude,
  documentInclude,
  toDocumentDto,
} from './document.mapper';
import {
  checkCounterparty,
  checkPayment,
  type DocumentRuleViolation,
  expectedCounterpartyKind,
} from './domain/document-rules';
import { recomputePaidAmounts } from './domain/ledger';

type CreateInput = z.output<typeof createDocumentSchema>;
type UpdateInput = z.output<typeof updateDocumentSchema>;
type PaymentInput = z.output<typeof createPaymentSchema>;
type Query = z.output<typeof documentQuerySchema>;
type Tx = Prisma.TransactionClient;

const RULE_ERRORS: Record<DocumentRuleViolation, [string, HttpStatus]> = {
  DOCUMENT_NOT_DRAFT: [
    'Seul un brouillon peut être modifié ainsi ou supprimé',
    HttpStatus.CONFLICT,
  ],
  DOCUMENT_NOT_ISSUED: [
    'Le document doit être émis pour enregistrer un paiement',
    HttpStatus.CONFLICT,
  ],
  DOCUMENT_HAS_PAYMENTS: [
    'Annulez d’abord les paiements enregistrés sur ce document',
    HttpStatus.CONFLICT,
  ],
  PAYMENT_EXCEEDS_BALANCE: ['Le paiement dépasse le reste dû', HttpStatus.BAD_REQUEST],
  PAYMENT_CURRENCY_MISMATCH: [
    'Le compte doit être dans la devise du document',
    HttpStatus.BAD_REQUEST,
  ],
  PAYMENT_BEFORE_ISSUE_DATE: [
    'Le paiement ne peut pas précéder la date d’émission',
    HttpStatus.BAD_REQUEST,
  ],
  COUNTERPARTY_KIND_MISMATCH: [
    'Un revenu se rattache à un client, une dépense à un fournisseur',
    HttpStatus.BAD_REQUEST,
  ],
  COUNTERPARTY_ARCHIVED: ['Ce tiers est archivé', HttpStatus.BAD_REQUEST],
  DOCUMENT_TOTAL_ZERO: ['Un document de montant nul ne peut pas être émis', HttpStatus.BAD_REQUEST],
};

function rule(violation: DocumentRuleViolation): AppException {
  const [message, status] = RULE_ERRORS[violation];
  return new AppException(violation, message, status);
}
const documentNotFound = () =>
  new AppException('DOCUMENT_NOT_FOUND', 'Document introuvable', HttpStatus.NOT_FOUND);
const concurrentUpdate = () =>
  new AppException(
    'CONCURRENT_UPDATE',
    'Le document a été modifié entre-temps : rechargez-le',
    HttpStatus.CONFLICT,
  );
const json = (value: Record<string, unknown>) => value as Prisma.InputJsonValue;

@Injectable()
export class DocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // -------------------------------------------------------------------------
  // Lecture
  // -------------------------------------------------------------------------

  async list(organizationId: string, query: Query): Promise<DocumentListDto> {
    const today = await this.today(organizationId);
    const where = this.whereFor(organizationId, query, today);
    const [field, order] = query.sort.split(':') as [
      'issueDate' | 'dueDate' | 'total',
      'asc' | 'desc',
    ];
    const [total, rows, sums] = await this.prisma.$transaction([
      this.prisma.document.count({ where }),
      this.prisma.document.findMany({
        where,
        include: documentInclude,
        orderBy: [{ [field]: order }, { createdAt: 'desc' }, { id: 'desc' }],
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      this.prisma.document.groupBy({
        by: ['currency'],
        where: { AND: [where, { lifecycle: 'ISSUED' }] },
        _sum: { total: true, paidAmount: true },
        orderBy: { currency: 'asc' },
      }),
    ]);
    const totals: CurrencyAmountsDto[] = sums.map((row) => {
      const billed = Money.of(row._sum?.total?.toFixed(4) ?? '0', row.currency);
      const paid = Money.of(row._sum?.paidAmount?.toFixed(4) ?? '0', row.currency);
      return {
        currency: row.currency,
        billed: billed.toString(),
        paid: paid.toString(),
        remaining: billed.minus(paid).toString(),
      };
    });
    return {
      data: rows.map((row) => toDocumentDto(row, today)),
      meta: { page: query.page, pageSize: query.pageSize, total },
      totals,
    };
  }

  /** Tous les documents correspondant aux filtres (export), sans pagination, plafonnés. */
  async exportList(organizationId: string, query: Query, limit: number): Promise<DocumentDto[]> {
    const today = await this.today(organizationId);
    const rows = await this.prisma.document.findMany({
      where: this.whereFor(organizationId, query, today),
      include: documentInclude,
      orderBy: [{ issueDate: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      take: limit,
    });
    return rows.map((row) => toDocumentDto(row, today));
  }

  async get(organizationId: string, documentId: string): Promise<DocumentDto> {
    const document = await this.prisma.document.findFirst({
      where: { id: documentId, organizationId },
      include: documentDetailInclude,
    });
    if (!document) throw documentNotFound();
    return toDocumentDto(document, await this.today(organizationId));
  }

  // -------------------------------------------------------------------------
  // Écriture
  // -------------------------------------------------------------------------

  async create(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    input: CreateInput,
  ): Promise<DocumentDto> {
    const totals = computeDocumentTotals(input.subtotal, input.taxRate, input.currency);
    return this.prisma.$transaction(async (tx) => {
      await this.checkCounterparty(
        tx,
        membership.organizationId,
        input.kind,
        input.counterpartyId ?? null,
      );
      await this.checkCategory(tx, membership.organizationId, input.kind, input.categoryId ?? null);
      await this.checkReference(
        tx,
        membership.organizationId,
        input.kind,
        input.reference ?? null,
        input.counterpartyId ?? null,
        null,
      );
      const created = await tx.document.create({
        data: {
          organizationId: membership.organizationId,
          kind: input.kind,
          counterpartyId: input.counterpartyId ?? null,
          reference: input.reference ?? null,
          issueDate: fromBusinessDate(input.issueDate),
          dueDate: fromBusinessDate(input.dueDate),
          currency: input.currency,
          subtotal: totals.subtotal.toStorageString(),
          taxRate: input.taxRate,
          taxAmount: totals.taxAmount.toStorageString(),
          total: totals.total.toStorageString(),
          categoryId: input.categoryId ?? null,
          description: input.description ?? null,
          createdById: actor.userId,
        },
        include: documentInclude,
      });
      await this.audit.record(
        {
          organizationId: membership.organizationId,
          actorUserId: actor.userId,
          action: 'document.created',
          entityType: 'document',
          entityId: created.id,
          after: json({ kind: created.kind, ...auditableDocument(created) }),
        },
        tx,
      );
      return toDocumentDto(created, await this.today(membership.organizationId, tx));
    });
  }

  /**
   * Brouillon : tout se modifie. Document émis : seuls l'échéance, la référence et la
   * description changent ; les montants et le tiers sont figés (garanti aussi en base).
   */
  async update(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    documentId: string,
    input: UpdateInput,
  ): Promise<DocumentDto> {
    return this.prisma.$transaction(async (tx) => {
      const before = await this.find(tx, membership.organizationId, documentId);
      if (before.version !== input.version) throw concurrentUpdate();
      if (before.lifecycle === 'CANCELLED') throw rule('DOCUMENT_NOT_DRAFT');
      const { version: _version, ...changes } = input;
      if (before.lifecycle === 'ISSUED') {
        const locked = Object.keys(changes).filter(
          (key) => !['dueDate', 'reference', 'description'].includes(key),
        );
        if (locked.length > 0) throw rule('DOCUMENT_NOT_DRAFT');
      }

      const counterpartyId =
        changes.counterpartyId === undefined ? before.counterpartyId : changes.counterpartyId;
      const categoryId = changes.categoryId === undefined ? before.categoryId : changes.categoryId;
      const reference = changes.reference === undefined ? before.reference : changes.reference;
      if (changes.counterpartyId !== undefined)
        await this.checkCounterparty(tx, membership.organizationId, before.kind, counterpartyId);
      if (changes.categoryId !== undefined)
        await this.checkCategory(tx, membership.organizationId, before.kind, categoryId);
      if (changes.reference !== undefined || changes.counterpartyId !== undefined) {
        await this.checkReference(
          tx,
          membership.organizationId,
          before.kind,
          reference,
          counterpartyId,
          before.id,
        );
      }

      const issueDate = changes.issueDate ?? toBusinessDate(before.issueDate);
      const dueDate = changes.dueDate ?? toBusinessDate(before.dueDate);
      if (dueDate < issueDate) {
        throw new AppException(
          'VALIDATION_FAILED',
          'L’échéance ne peut pas précéder la date d’émission',
          HttpStatus.BAD_REQUEST,
        );
      }
      const currency = changes.currency ?? before.currency;
      const totals = computeDocumentTotals(
        changes.subtotal ?? before.subtotal.toFixed(4),
        changes.taxRate ?? before.taxRate.toFixed(2),
        currency,
      );

      const financial =
        before.lifecycle === 'DRAFT'
          ? {
              counterpartyId,
              categoryId,
              issueDate: fromBusinessDate(issueDate),
              currency,
              subtotal: totals.subtotal.toStorageString(),
              taxRate: changes.taxRate ?? before.taxRate,
              taxAmount: totals.taxAmount.toStorageString(),
              total: totals.total.toStorageString(),
            }
          : {};
      const result = await tx.document.updateMany({
        where: { id: before.id, organizationId: membership.organizationId, version: input.version },
        data: {
          ...financial,
          dueDate: fromBusinessDate(dueDate),
          reference,
          description: changes.description === undefined ? before.description : changes.description,
          version: { increment: 1 },
        },
      });
      if (result.count !== 1) throw concurrentUpdate();
      const after = await tx.document.findFirstOrThrow({
        where: { id: before.id },
        include: documentInclude,
      });
      const diff = changedFields(auditableDocument(before), auditableDocument(after));
      if (diff) {
        await this.audit.record(
          {
            organizationId: membership.organizationId,
            actorUserId: actor.userId,
            action: 'document.updated',
            entityType: 'document',
            entityId: after.id,
            before: json(diff.before),
            after: json(diff.after),
          },
          tx,
        );
      }
      return toDocumentDto(after, await this.today(membership.organizationId, tx));
    });
  }

  /** Émet un brouillon : ses montants sont figés et il entre dans les créances ou les dettes. */
  async issue(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    documentId: string,
  ): Promise<DocumentDto> {
    await this.prisma.$transaction(async (tx) => {
      const document = await this.find(tx, membership.organizationId, documentId);
      if (document.lifecycle !== 'DRAFT') throw rule('DOCUMENT_NOT_DRAFT');
      if (!document.total.greaterThan(0)) throw rule('DOCUMENT_TOTAL_ZERO');
      const result = await tx.document.updateMany({
        where: { id: document.id, organizationId: membership.organizationId, lifecycle: 'DRAFT' },
        data: { lifecycle: 'ISSUED', issuedAt: new Date(), version: { increment: 1 } },
      });
      if (result.count !== 1) throw concurrentUpdate();
      await this.audit.record(
        {
          organizationId: membership.organizationId,
          actorUserId: actor.userId,
          action: 'document.issued',
          entityType: 'document',
          entityId: document.id,
          before: { lifecycle: 'DRAFT' },
          after: { lifecycle: 'ISSUED' },
        },
        tx,
      );
    });
    return this.get(membership.organizationId, documentId);
  }

  /** Annule un document sans paiement actif ; il reste visible avec son motif. */
  async cancel(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    documentId: string,
    reason: string,
  ): Promise<DocumentDto> {
    await this.prisma.$transaction(async (tx) => {
      const document = await this.find(tx, membership.organizationId, documentId);
      if (document.lifecycle === 'CANCELLED') throw rule('DOCUMENT_NOT_ISSUED');
      if (await this.hasActivePayments(tx, document.id)) throw rule('DOCUMENT_HAS_PAYMENTS');
      await tx.document.update({
        where: { id: document.id },
        data: {
          lifecycle: 'CANCELLED',
          cancelledAt: new Date(),
          cancelReason: reason,
          version: { increment: 1 },
        },
      });
      await this.audit.record(
        {
          organizationId: membership.organizationId,
          actorUserId: actor.userId,
          action: 'document.cancelled',
          entityType: 'document',
          entityId: document.id,
          before: { lifecycle: document.lifecycle },
          after: { lifecycle: 'CANCELLED', reason },
        },
        tx,
      );
    });
    return this.get(membership.organizationId, documentId);
  }

  async remove(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    documentId: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const document = await this.find(tx, membership.organizationId, documentId);
      if (document.lifecycle !== 'DRAFT') throw rule('DOCUMENT_NOT_DRAFT');
      await tx.document.delete({ where: { id: document.id } });
      await this.audit.record(
        {
          organizationId: membership.organizationId,
          actorUserId: actor.userId,
          action: 'document.deleted',
          entityType: 'document',
          entityId: document.id,
          before: json(auditableDocument(document)),
        },
        tx,
      );
    });
  }

  /**
   * Enregistre un paiement : crée la transaction (encaissement ou décaissement) sur le compte
   * choisi et la relie au document. Le reste dû ne baisse qu'une fois la transaction validée.
   * La transaction liée n'est pas recomptée dans le chiffre d'affaires (arbitrage A1).
   */
  async addPayment(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    documentId: string,
    input: PaymentInput,
  ): Promise<DocumentDto> {
    if (!hasPermission(membership.role, Permission.TRANSACTIONS_WRITE)) {
      throw new AppException(
        'FORBIDDEN',
        'Votre rôle ne permet pas de saisir des transactions',
        HttpStatus.FORBIDDEN,
      );
    }
    if (input.validate && !hasPermission(membership.role, Permission.TRANSACTIONS_VALIDATE)) {
      throw new AppException(
        'FORBIDDEN',
        'Votre rôle ne permet pas de valider des transactions',
        HttpStatus.FORBIDDEN,
      );
    }
    await this.prisma.$transaction(async (tx) => {
      const document = await this.find(tx, membership.organizationId, documentId);
      // Verrouille le document : deux paiements simultanés ne peuvent pas dépasser le reste dû.
      await tx.$queryRaw`SELECT id FROM documents WHERE id = ${document.id}::uuid FOR UPDATE`;
      const account = await tx.financialAccount.findFirst({
        where: { id: input.accountId, organizationId: membership.organizationId },
      });
      if (!account)
        throw new AppException(
          'ACCOUNT_NOT_FOUND',
          'Compte financier introuvable',
          HttpStatus.NOT_FOUND,
        );
      const accountViolation = checkAccount({
        account: {
          isActive: account.isActive,
          openingBalanceDate: toBusinessDate(account.openingBalanceDate),
        },
        date: input.date,
      });
      if (accountViolation) {
        throw new AppException(
          accountViolation,
          accountViolation === 'ACCOUNT_INACTIVE'
            ? 'Ce compte est désactivé'
            : 'La date est antérieure au solde initial du compte',
          HttpStatus.BAD_REQUEST,
        );
      }

      const committed = await this.committedPayments(tx, document);
      const amount = Money.of(
        input.amount,
        account.currency === document.currency ? document.currency : account.currency,
      );
      const violation = checkPayment({
        lifecycle: document.lifecycle,
        documentCurrency: document.currency,
        accountCurrency: account.currency,
        issueDate: toBusinessDate(document.issueDate),
        date: input.date,
        total: Money.of(document.total.toFixed(4), document.currency),
        committed,
        amount: Money.of(input.amount, document.currency),
      });
      if (violation) throw rule(violation);

      const category = document.categoryId
        ? await tx.category.findFirst({ where: { id: document.categoryId, archivedAt: null } })
        : null;
      const direction = document.kind === 'INVOICE' ? ('IN' as const) : ('OUT' as const);
      const description = `${document.kind === 'INVOICE' ? 'Encaissement' : 'Règlement'} ${document.reference ?? 'document'}`;
      const now = new Date();
      const transaction = await tx.transaction.create({
        data: {
          organizationId: membership.organizationId,
          accountId: account.id,
          date: fromBusinessDate(input.date),
          description,
          amount: amount.toStorageString(),
          direction,
          currency: account.currency,
          type: document.kind === 'INVOICE' ? 'INCOME' : 'EXPENSE',
          categoryId: category?.id ?? null,
          counterpartyId: document.counterpartyId,
          externalRef: document.reference,
          dedupHash: computeDedupHash({
            accountId: account.id,
            date: input.date,
            amount: amount.toStorageString(),
            direction,
            description,
            externalRef: document.reference,
          }),
          createdById: actor.userId,
          ...(input.validate
            ? { status: 'VALIDATED', validatedAt: now, validatedById: actor.userId }
            : {}),
        },
      });
      const payment = await tx.payment.create({
        data: {
          organizationId: membership.organizationId,
          documentId: document.id,
          transactionId: transaction.id,
          amount: amount.toStorageString(),
        },
      });
      await recomputePaidAmounts(tx, [document.id]);
      await this.audit.record(
        {
          organizationId: membership.organizationId,
          actorUserId: actor.userId,
          action: 'document.payment_recorded',
          entityType: 'document',
          entityId: document.id,
          after: json({
            paymentId: payment.id,
            transactionId: transaction.id,
            amount: amount.toStorageString(),
            date: input.date,
            status: transaction.status,
          }),
        },
        tx,
      );
      await this.audit.record(
        {
          organizationId: membership.organizationId,
          actorUserId: actor.userId,
          action: 'transaction.created',
          entityType: 'transaction',
          entityId: transaction.id,
          after: json({
            documentId: document.id,
            amount: amount.toStorageString(),
            status: transaction.status,
          }),
        },
        tx,
      );
    });
    return this.get(membership.organizationId, documentId);
  }

  // -------------------------------------------------------------------------
  // Outils internes
  // -------------------------------------------------------------------------

  private whereFor(organizationId: string, query: Query, today: string): Prisma.DocumentWhereInput {
    const and: Prisma.DocumentWhereInput[] = [
      { organizationId, ...(query.kind ? { kind: query.kind } : {}) },
    ];
    if (query.counterpartyId) and.push({ counterpartyId: query.counterpartyId });
    if (query.categoryId) and.push({ categoryId: query.categoryId });
    if (query.dateFrom) and.push({ issueDate: { gte: fromBusinessDate(query.dateFrom) } });
    if (query.dateTo) and.push({ issueDate: { lte: fromBusinessDate(query.dateTo) } });
    if (query.q) {
      and.push({
        OR: [
          { reference: { contains: query.q, mode: 'insensitive' } },
          { description: { contains: query.q, mode: 'insensitive' } },
          { counterparty: { name: { contains: query.q, mode: 'insensitive' } } },
        ],
      });
    }
    const fields = this.prisma.document.fields;
    const todayDate = fromBusinessDate(today);
    const unpaid: Prisma.DocumentWhereInput = { paidAmount: { lt: fields.total } };
    switch (query.status) {
      case 'DRAFT':
        and.push({ lifecycle: 'DRAFT' });
        break;
      case 'CANCELLED':
        and.push({ lifecycle: 'CANCELLED' });
        break;
      case 'PAID':
        and.push({ lifecycle: 'ISSUED', paidAmount: { gte: fields.total } });
        break;
      case 'OVERDUE':
        and.push({ lifecycle: 'ISSUED', dueDate: { lt: todayDate } }, unpaid);
        break;
      case 'PARTIALLY_PAID':
        and.push(
          { lifecycle: 'ISSUED', dueDate: { gte: todayDate }, paidAmount: { gt: 0 } },
          unpaid,
        );
        break;
      case 'ISSUED':
        and.push({ lifecycle: 'ISSUED', dueDate: { gte: todayDate }, paidAmount: 0 }, unpaid);
        break;
      default:
        break;
    }
    return { AND: and };
  }

  private async find(
    tx: Tx | PrismaService,
    organizationId: string,
    documentId: string,
  ): Promise<Document> {
    const document = await tx.document.findFirst({ where: { id: documentId, organizationId } });
    if (!document) throw documentNotFound();
    return document;
  }

  private async today(
    organizationId: string,
    tx: Tx | PrismaService = this.prisma,
  ): Promise<string> {
    const organization = await tx.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { timezone: true },
    });
    return todayIn(organization.timezone);
  }

  /** Paiements non annulés (brouillons compris) : base du contrôle de dépassement. */
  private async committedPayments(tx: Tx, document: Document): Promise<Money> {
    const payments = await tx.payment.findMany({
      where: { documentId: document.id, transaction: { status: { not: 'VOIDED' } } },
      select: { amount: true },
    });
    return sum(
      payments.map((p) => Money.of(p.amount.toFixed(4), document.currency)),
      document.currency,
    );
  }

  private async hasActivePayments(tx: Tx, documentId: string): Promise<boolean> {
    return (
      (await tx.payment.count({
        where: { documentId, transaction: { status: { not: 'VOIDED' } } },
      })) > 0
    );
  }

  private async checkCounterparty(
    tx: Tx,
    organizationId: string,
    kind: DocumentKind,
    counterpartyId: string | null,
  ) {
    if (!counterpartyId) return;
    const counterparty = await tx.counterparty.findFirst({
      where: { id: counterpartyId, organizationId },
    });
    if (!counterparty)
      throw new AppException('COUNTERPARTY_NOT_FOUND', 'Tiers introuvable', HttpStatus.NOT_FOUND);
    const violation = checkCounterparty({
      expected: expectedCounterpartyKind(kind),
      counterparty: { kind: counterparty.kind, archived: counterparty.archivedAt !== null },
    });
    if (violation) throw rule(violation);
  }

  private async checkCategory(
    tx: Tx,
    organizationId: string,
    kind: DocumentKind,
    categoryId: string | null,
  ) {
    if (!categoryId) return;
    const category = await tx.category.findFirst({ where: { id: categoryId, organizationId } });
    if (!category)
      throw new AppException('CATEGORY_NOT_FOUND', 'Catégorie introuvable', HttpStatus.NOT_FOUND);
    if (category.kind !== (kind === 'INVOICE' ? 'INCOME' : 'EXPENSE')) {
      throw new AppException(
        'CATEGORY_KIND_MISMATCH',
        'La catégorie ne correspond pas au type de document',
        HttpStatus.BAD_REQUEST,
      );
    }
    if (category.archivedAt)
      throw new AppException(
        'CATEGORY_ARCHIVED',
        'Cette catégorie est archivée',
        HttpStatus.BAD_REQUEST,
      );
  }

  /**
   * Référence unique : par organisation pour une facture émise, par fournisseur pour une
   * facture fournisseur (deux fournisseurs peuvent utiliser le même numéro).
   */
  private async checkReference(
    tx: Tx,
    organizationId: string,
    kind: DocumentKind,
    reference: string | null,
    counterpartyId: string | null,
    excludeId: string | null,
  ) {
    if (!reference) return;
    const existing = await tx.document.findFirst({
      where: {
        organizationId,
        kind,
        reference,
        ...(kind === 'BILL' ? { counterpartyId } : {}),
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
      select: { id: true },
    });
    if (existing) {
      throw new AppException(
        'DOCUMENT_REFERENCE_TAKEN',
        'Un document porte déjà cette référence',
        HttpStatus.CONFLICT,
      );
    }
  }
}
