import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type createTransactionSchema,
  type createTransferSchema,
  hasPermission,
  Permission,
  type TransactionDto,
  type TransactionHistoryEntryDto,
  type TransactionListDto,
  type transactionQuerySchema,
  type updateTransactionSchema,
} from '@financepilot/contracts';
import { Money, sum } from '@financepilot/money';
import { type FinancialAccount, Prisma, type Transaction } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { type z } from 'zod';
import {
  type AuthenticatedUser,
  type CurrentMembershipContext,
} from '../../common/auth/decorators';
import { fromBusinessDate, toBusinessDate } from '../../common/dates/business-date';
import { AppException } from '../../common/errors/app-exception';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService, changedFields } from '../audit/audit.service';
import { computeDedupHash } from './domain/dedup-hash';
import {
  checkAccount,
  checkCategory,
  lifecycle,
  resolveDirection,
  type TransactionRuleViolation,
} from './domain/transaction-rules';
import {
  auditableTransaction,
  toTransactionDto,
  transactionInclude,
  type TransactionWithRelations,
} from './transaction.mapper';

import {
  checkCounterparty as checkCounterpartyRule,
  expectedCounterpartyKind,
} from '../documents/domain/document-rules';
import { documentsPaidBy, recomputePaidAmounts } from '../documents/domain/ledger';

type CreateInput = z.output<typeof createTransactionSchema>;
type TransferInput = z.output<typeof createTransferSchema>;
type UpdateInput = z.output<typeof updateTransactionSchema>;
type Query = z.output<typeof transactionQuerySchema>;
type Tx = Prisma.TransactionClient;

const LINKED_RULES = {
  COUNTERPARTY_NOT_ALLOWED: [
    'Un transfert ou un ajustement n’a pas de client ni de fournisseur',
    HttpStatus.BAD_REQUEST,
  ],
  COUNTERPARTY_KIND_MISMATCH: [
    'Un revenu se rattache à un client, une dépense à un fournisseur',
    HttpStatus.BAD_REQUEST,
  ],
  COUNTERPARTY_ARCHIVED: ['Ce tiers est archivé', HttpStatus.BAD_REQUEST],
  TRANSACTION_LINKED_TO_DOCUMENT: [
    'Cette transaction règle une facture : annulez-la puis enregistrez un nouveau paiement depuis la facture',
    HttpStatus.CONFLICT,
  ],
} as const satisfies Record<string, [string, HttpStatus]>;

function linkedRule(code: keyof typeof LINKED_RULES): AppException {
  const [message, status] = LINKED_RULES[code];
  return new AppException(code, message, status);
}

const RULE_ERRORS: Record<TransactionRuleViolation, [string, HttpStatus]> = {
  ACCOUNT_INACTIVE: ['Ce compte est désactivé', HttpStatus.BAD_REQUEST],
  DATE_BEFORE_OPENING_BALANCE: [
    'La date est antérieure au solde initial du compte',
    HttpStatus.BAD_REQUEST,
  ],
  CATEGORY_KIND_MISMATCH: [
    'La catégorie ne correspond pas au type (revenu ou dépense)',
    HttpStatus.BAD_REQUEST,
  ],
  CATEGORY_ARCHIVED: ['Cette catégorie est archivée', HttpStatus.BAD_REQUEST],
  CATEGORY_NOT_ALLOWED: [
    'Un transfert ou un ajustement n’a pas de catégorie',
    HttpStatus.BAD_REQUEST,
  ],
  DIRECTION_REQUIRED: ['Le sens est obligatoire pour un ajustement', HttpStatus.BAD_REQUEST],
  TRANSACTION_NOT_DRAFT: [
    'Seul un brouillon peut être modifié, validé ou supprimé',
    HttpStatus.CONFLICT,
  ],
  TRANSACTION_ALREADY_VOIDED: ['Cette transaction est déjà annulée', HttpStatus.CONFLICT],
  TRANSFER_EDIT_NOT_SUPPORTED: [
    'Un transfert se supprime ou s’annule, puis se ressaisit',
    HttpStatus.CONFLICT,
  ],
  TRANSFER_AMOUNT_REQUIRED: [
    'Entre deux devises, indiquez le montant reçu',
    HttpStatus.BAD_REQUEST,
  ],
};

function rule(violation: TransactionRuleViolation): AppException {
  const [message, status] = RULE_ERRORS[violation];
  return new AppException(violation, message, status);
}

const notFound = (code: string, message: string) =>
  new AppException(code, message, HttpStatus.NOT_FOUND);
const transactionNotFound = () => notFound('TRANSACTION_NOT_FOUND', 'Transaction introuvable');
const concurrentUpdate = () =>
  new AppException(
    'CONCURRENT_UPDATE',
    'La transaction a été modifiée entre-temps : rechargez-la avant de recommencer',
    HttpStatus.CONFLICT,
  );

const json = (value: Record<string, unknown>) => value as Prisma.InputJsonValue;

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // -------------------------------------------------------------------------
  // Lecture
  // -------------------------------------------------------------------------

  async list(organizationId: string, query: Query): Promise<TransactionListDto> {
    const where = this.whereFor(organizationId, query);
    const [sortField, sortOrder] = query.sort.split(':') as ['date' | 'amount', 'asc' | 'desc'];
    const orderBy: Prisma.TransactionOrderByWithRelationInput[] =
      sortField === 'amount'
        ? [{ amount: sortOrder }, { date: 'desc' }, { id: 'desc' }]
        : [{ date: sortOrder }, { createdAt: sortOrder }, { id: sortOrder }];

    const [total, rows, sums] = await this.prisma.$transaction([
      this.prisma.transaction.count({ where }),
      this.prisma.transaction.findMany({
        where,
        include: transactionInclude,
        orderBy,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
      // Totaux des écritures validées correspondant aux filtres, par devise et par sens. Les
      // transferts entre comptes en sont exclus (ni entrée ni sortie réelle de trésorerie), sauf
      // si l'on filtre explicitement sur les transferts.
      this.prisma.transaction.groupBy({
        by: ['currency', 'direction'],
        where: {
          AND: [
            where,
            { status: 'VALIDATED' },
            ...(query.type === 'TRANSFER' ? [] : [{ type: { not: 'TRANSFER' as const } }]),
          ],
        },
        _sum: { amount: true },
        orderBy: [{ currency: 'asc' }, { direction: 'asc' }],
      }),
    ]);

    const currencies = [...new Set(sums.map((s) => s.currency))];
    const totals = currencies.map((currency) => {
      const amountFor = (direction: 'IN' | 'OUT') =>
        Money.of(
          sums
            .find((s) => s.currency === currency && s.direction === direction)
            ?._sum?.amount?.toFixed(4) ?? '0',
          currency,
        );
      const totalIn = amountFor('IN');
      const totalOut = amountFor('OUT');
      return {
        currency,
        in: totalIn.toString(),
        out: totalOut.toString(),
        net: sum([totalIn, totalOut.negate()], currency).toString(),
      };
    });

    return {
      data: await this.withCounterparts(rows),
      meta: { page: query.page, pageSize: query.pageSize, total },
      totals,
    };
  }

  /** Toutes les transactions correspondant aux filtres (export), sans pagination, plafonnées. */
  async exportList(organizationId: string, query: Query, limit: number): Promise<TransactionDto[]> {
    const rows = await this.prisma.transaction.findMany({
      where: this.whereFor(organizationId, query),
      include: transactionInclude,
      orderBy: [{ date: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      take: limit,
    });
    return this.withCounterparts(rows);
  }

  async get(organizationId: string, transactionId: string): Promise<TransactionDto> {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id: transactionId, organizationId },
      include: transactionInclude,
    });
    if (!transaction) throw transactionNotFound();
    const [dto] = await this.withCounterparts([transaction]);
    if (!dto) throw transactionNotFound();
    return dto;
  }

  /** Historique d'une transaction (journal d'audit), du plus ancien au plus récent. */
  async history(
    organizationId: string,
    transactionId: string,
  ): Promise<TransactionHistoryEntryDto[]> {
    const transaction = await this.prisma.transaction.findFirst({
      where: { id: transactionId, organizationId },
    });
    if (!transaction) throw transactionNotFound();
    const entityIds = [
      transaction.id,
      ...(transaction.transferGroupId ? [transaction.transferGroupId] : []),
    ];
    const logs = await this.prisma.auditLog.findMany({
      where: {
        organizationId,
        entityId: { in: entityIds },
        entityType: { in: ['transaction', 'transfer'] },
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    const actorIds = [
      ...new Set(logs.flatMap((log) => (log.actorUserId ? [log.actorUserId] : []))),
    ];
    const actors = new Map(
      (
        await this.prisma.user.findMany({
          where: { id: { in: actorIds } },
          select: { id: true, fullName: true },
        })
      ).map((actor) => [actor.id, actor]),
    );
    return logs.map((log) => ({
      id: log.id,
      action: log.action,
      actor: log.actorUserId ? (actors.get(log.actorUserId) ?? null) : null,
      before: log.before,
      after: log.after,
      createdAt: log.createdAt.toISOString(),
    }));
  }

  // -------------------------------------------------------------------------
  // Écriture
  // -------------------------------------------------------------------------

  async create(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    input: CreateInput,
  ): Promise<TransactionDto> {
    if (input.validate) this.assertCanValidate(membership);
    return this.prisma.$transaction(async (tx) => {
      const account = await this.findAccount(tx, membership.organizationId, input.accountId);
      this.check(checkAccount({ account: this.accountShape(account), date: input.date }));
      const direction = resolveDirection(input.type, input.direction);
      if (direction !== 'IN' && direction !== 'OUT') throw rule(direction);
      await this.checkCategory(tx, membership.organizationId, input.type, input.categoryId ?? null);
      await this.checkCounterparty(
        tx,
        membership.organizationId,
        input.type,
        input.counterpartyId ?? null,
      );

      const amount = Money.of(input.amount, account.currency).toStorageString();
      const dedupHash = computeDedupHash({
        accountId: account.id,
        date: input.date,
        amount,
        direction,
        description: input.description,
        externalRef: input.externalRef ?? null,
      });
      if (!input.allowDuplicate) {
        const duplicate = await tx.transaction.findFirst({
          where: {
            organizationId: membership.organizationId,
            dedupHash,
            status: { not: 'VOIDED' },
          },
          select: { id: true },
        });
        if (duplicate) {
          throw new AppException(
            'POSSIBLE_DUPLICATE',
            'Une transaction identique existe déjà (même compte, date, montant et libellé)',
            HttpStatus.CONFLICT,
          );
        }
      }

      const now = new Date();
      const created = await tx.transaction.create({
        data: {
          organizationId: membership.organizationId,
          accountId: account.id,
          date: fromBusinessDate(input.date),
          description: input.description,
          amount,
          direction,
          currency: account.currency,
          type: input.type,
          categoryId: input.categoryId ?? null,
          counterpartyId: input.counterpartyId ?? null,
          externalRef: input.externalRef ?? null,
          dedupHash,
          createdById: actor.userId,
          ...(input.validate
            ? { status: 'VALIDATED', validatedAt: now, validatedById: actor.userId }
            : {}),
        },
        include: transactionInclude,
      });
      await this.audit.record(
        {
          organizationId: membership.organizationId,
          actorUserId: actor.userId,
          action: 'transaction.created',
          entityType: 'transaction',
          entityId: created.id,
          after: json(auditableTransaction(created)),
        },
        tx,
      );
      return toTransactionDto(created);
    });
  }

  /**
   * Transfert entre deux comptes de l'organisation : deux écritures liées (sortie / entrée) de type
   * TRANSFER, jamais comptées comme revenu ni comme dépense (CDC §4.6, §13.2).
   */
  async createTransfer(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    input: TransferInput,
  ): Promise<TransactionDto[]> {
    if (input.validate) this.assertCanValidate(membership);
    return this.prisma.$transaction(async (tx) => {
      const from = await this.findAccount(tx, membership.organizationId, input.fromAccountId);
      const to = await this.findAccount(tx, membership.organizationId, input.toAccountId);
      for (const account of [from, to]) {
        this.check(checkAccount({ account: this.accountShape(account), date: input.date }));
      }

      const debit = Money.of(input.amount, from.currency);
      let credit: Money;
      if (from.currency === to.currency) {
        if (
          input.toAmount !== undefined &&
          !Money.of(input.toAmount, to.currency).equals(Money.of(input.amount, to.currency))
        ) {
          throw new AppException(
            'TRANSFER_AMOUNT_MISMATCH',
            'Dans la même devise, le montant reçu est égal au montant envoyé',
            HttpStatus.BAD_REQUEST,
          );
        }
        credit = Money.of(input.amount, to.currency);
      } else {
        if (input.toAmount === undefined) throw rule('TRANSFER_AMOUNT_REQUIRED');
        credit = Money.of(input.toAmount, to.currency);
      }

      const transferGroupId = randomUUID();
      const now = new Date();
      const status = input.validate
        ? ({ status: 'VALIDATED', validatedAt: now, validatedById: actor.userId } as const)
        : {};
      const legs = [
        { account: from, amount: debit, direction: 'OUT' as const },
        { account: to, amount: credit, direction: 'IN' as const },
      ];
      const created: TransactionWithRelations[] = [];
      for (const leg of legs) {
        created.push(
          await tx.transaction.create({
            data: {
              organizationId: membership.organizationId,
              accountId: leg.account.id,
              date: fromBusinessDate(input.date),
              description: input.description,
              amount: leg.amount.toStorageString(),
              direction: leg.direction,
              currency: leg.account.currency,
              type: 'TRANSFER',
              externalRef: input.externalRef ?? null,
              transferGroupId,
              dedupHash: computeDedupHash({
                accountId: leg.account.id,
                date: input.date,
                amount: leg.amount.toStorageString(),
                direction: leg.direction,
                description: input.description,
                externalRef: input.externalRef ?? null,
              }),
              createdById: actor.userId,
              ...status,
            },
            include: transactionInclude,
          }),
        );
      }
      await this.audit.record(
        {
          organizationId: membership.organizationId,
          actorUserId: actor.userId,
          action: 'transfer.created',
          entityType: 'transfer',
          entityId: transferGroupId,
          after: json({
            from: { accountId: from.id, amount: debit.toStorageString(), currency: from.currency },
            to: { accountId: to.id, amount: credit.toStorageString(), currency: to.currency },
            date: input.date,
            status: input.validate ? 'VALIDATED' : 'DRAFT',
          }),
        },
        tx,
      );
      const [out, into] = created as [TransactionWithRelations, TransactionWithRelations];
      return [toTransactionDto(out, into.account), toTransactionDto(into, out.account)];
    });
  }

  async update(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    transactionId: string,
    input: UpdateInput,
  ): Promise<TransactionDto> {
    return this.prisma.$transaction(async (tx) => {
      const before = await this.findTransaction(tx, membership.organizationId, transactionId);
      if (before.type === 'TRANSFER') throw rule('TRANSFER_EDIT_NOT_SUPPORTED');
      this.check(lifecycle.canEdit(before.status));
      if (before.version !== input.version) throw concurrentUpdate();
      // Une transaction de paiement suit sa facture : montant, compte et tiers ne se modifient pas ici.
      if (await tx.payment.count({ where: { transactionId: before.id } })) {
        throw linkedRule('TRANSACTION_LINKED_TO_DOCUMENT');
      }

      const account = await this.findAccount(
        tx,
        membership.organizationId,
        input.accountId ?? before.accountId,
      );
      const date = input.date ?? toBusinessDate(before.date);
      this.check(checkAccount({ account: this.accountShape(account), date }));
      const direction = resolveDirection(before.type, input.direction ?? before.direction);
      if (direction !== 'IN' && direction !== 'OUT') throw rule(direction);
      const categoryId = input.categoryId === undefined ? before.categoryId : input.categoryId;
      if (input.categoryId !== undefined || input.accountId !== undefined) {
        await this.checkCategory(tx, membership.organizationId, before.type, categoryId);
      }
      const counterpartyId =
        input.counterpartyId === undefined ? before.counterpartyId : input.counterpartyId;
      if (input.counterpartyId !== undefined) {
        await this.checkCounterparty(tx, membership.organizationId, before.type, counterpartyId);
      }

      const amount = Money.of(
        input.amount ?? before.amount.toFixed(4),
        account.currency,
      ).toStorageString();
      const description = input.description ?? before.description;
      const externalRef = input.externalRef === undefined ? before.externalRef : input.externalRef;
      const result = await tx.transaction.updateMany({
        where: {
          id: before.id,
          organizationId: membership.organizationId,
          version: input.version,
          status: 'DRAFT',
        },
        data: {
          accountId: account.id,
          currency: account.currency,
          date: fromBusinessDate(date),
          description,
          amount,
          direction,
          categoryId,
          counterpartyId,
          externalRef,
          dedupHash: computeDedupHash({
            accountId: account.id,
            date,
            amount,
            direction,
            description,
            externalRef,
          }),
          version: { increment: 1 },
        },
      });
      if (result.count !== 1) throw concurrentUpdate();

      const after = await tx.transaction.findFirstOrThrow({
        where: { id: before.id },
        include: transactionInclude,
      });
      const diff = changedFields(auditableTransaction(before), auditableTransaction(after));
      if (diff) {
        await this.audit.record(
          {
            organizationId: membership.organizationId,
            actorUserId: actor.userId,
            action: 'transaction.updated',
            entityType: 'transaction',
            entityId: after.id,
            before: json(diff.before),
            after: json(diff.after),
          },
          tx,
        );
      }
      return toTransactionDto(after);
    });
  }

  /** Valide un brouillon (les deux écritures d'un transfert ensemble). */
  async validate(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    transactionId: string,
  ): Promise<TransactionDto> {
    await this.prisma.$transaction(async (tx) => {
      const members = await this.groupOf(tx, membership.organizationId, transactionId);
      for (const member of members) {
        this.check(lifecycle.canValidate(member.status));
        const account = await this.findAccount(tx, membership.organizationId, member.accountId);
        this.check(
          checkAccount({ account: this.accountShape(account), date: toBusinessDate(member.date) }),
        );
      }
      const result = await tx.transaction.updateMany({
        where: {
          id: { in: members.map((m) => m.id) },
          organizationId: membership.organizationId,
          status: 'DRAFT',
        },
        data: {
          status: 'VALIDATED',
          validatedAt: new Date(),
          validatedById: actor.userId,
          version: { increment: 1 },
        },
      });
      if (result.count !== members.length) throw concurrentUpdate();
      await this.syncPaidAmounts(tx, members);
      for (const member of members) {
        await this.audit.record(
          {
            organizationId: membership.organizationId,
            actorUserId: actor.userId,
            action: 'transaction.validated',
            entityType: 'transaction',
            entityId: member.id,
            before: { status: 'DRAFT' },
            after: { status: 'VALIDATED' },
          },
          tx,
        );
      }
    });
    return this.get(membership.organizationId, transactionId);
  }

  /**
   * Annule une écriture (et l'autre écriture d'un transfert). Elle reste visible avec son motif,
   * mais ne compte plus dans aucun solde ni indicateur.
   */
  async void(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    transactionId: string,
    reason: string,
  ): Promise<TransactionDto> {
    await this.prisma.$transaction(async (tx) => {
      const members = await this.groupOf(tx, membership.organizationId, transactionId);
      for (const member of members) this.check(lifecycle.canVoid(member.status));
      const result = await tx.transaction.updateMany({
        where: {
          id: { in: members.map((m) => m.id) },
          organizationId: membership.organizationId,
          status: { not: 'VOIDED' },
        },
        data: {
          status: 'VOIDED',
          voidedAt: new Date(),
          voidedById: actor.userId,
          voidReason: reason,
          version: { increment: 1 },
        },
      });
      if (result.count !== members.length) throw concurrentUpdate();
      await this.syncPaidAmounts(tx, members);
      for (const member of members) {
        await this.audit.record(
          {
            organizationId: membership.organizationId,
            actorUserId: actor.userId,
            action: 'transaction.voided',
            entityType: 'transaction',
            entityId: member.id,
            before: { status: member.status },
            after: { status: 'VOIDED', reason },
          },
          tx,
        );
      }
    });
    return this.get(membership.organizationId, transactionId);
  }

  /** Supprime un brouillon (jamais une écriture validée : elle s'annule). */
  async remove(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    transactionId: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const members = await this.groupOf(tx, membership.organizationId, transactionId);
      for (const member of members) this.check(lifecycle.canDelete(member.status));
      const documentIds = await documentsPaidBy(
        tx,
        members.map((m) => m.id),
      );
      const result = await tx.transaction.deleteMany({
        where: {
          id: { in: members.map((m) => m.id) },
          organizationId: membership.organizationId,
          status: 'DRAFT',
        },
      });
      if (result.count !== members.length) throw concurrentUpdate();
      // Le paiement disparaît avec son brouillon (cascade) : le reste dû est recalculé.
      await recomputePaidAmounts(tx, documentIds);
      for (const member of members) {
        await this.audit.record(
          {
            organizationId: membership.organizationId,
            actorUserId: actor.userId,
            action: 'transaction.deleted',
            entityType: 'transaction',
            entityId: member.id,
            before: json(auditableTransaction(member)),
          },
          tx,
        );
      }
    });
  }

  // -------------------------------------------------------------------------
  // Outils internes
  // -------------------------------------------------------------------------

  whereFor(organizationId: string, query: Query): Prisma.TransactionWhereInput {
    const and: Prisma.TransactionWhereInput[] = [{ organizationId }];
    if (query.accountId) and.push({ accountId: query.accountId });
    if (query.categoryId) and.push({ categoryId: query.categoryId });
    if (query.importBatchId) and.push({ importBatchId: query.importBatchId });
    if (query.type) and.push({ type: query.type });
    if (query.status) and.push({ status: query.status });
    if (query.direction) and.push({ direction: query.direction });
    if (query.dateFrom) and.push({ date: { gte: fromBusinessDate(query.dateFrom) } });
    if (query.dateTo) and.push({ date: { lte: fromBusinessDate(query.dateTo) } });
    if (query.amountMin) and.push({ amount: { gte: new Prisma.Decimal(query.amountMin) } });
    if (query.amountMax) and.push({ amount: { lte: new Prisma.Decimal(query.amountMax) } });
    if (query.q) {
      and.push({
        OR: [
          { description: { contains: query.q, mode: 'insensitive' } },
          { externalRef: { contains: query.q, mode: 'insensitive' } },
        ],
      });
    }
    return { AND: and };
  }

  /** Ajoute à chaque écriture de transfert le compte de l'autre écriture. */
  private async withCounterparts(rows: TransactionWithRelations[]): Promise<TransactionDto[]> {
    const groupIds = [
      ...new Set(rows.flatMap((row) => (row.transferGroupId ? [row.transferGroupId] : []))),
    ];
    const legs = groupIds.length
      ? await this.prisma.transaction.findMany({
          where: { transferGroupId: { in: groupIds } },
          select: {
            id: true,
            transferGroupId: true,
            account: { select: { id: true, name: true } },
          },
        })
      : [];
    return rows.map((row) => {
      const counterpart = legs.find(
        (leg) => leg.transferGroupId === row.transferGroupId && leg.id !== row.id,
      );
      return toTransactionDto(row, counterpart?.account ?? null);
    });
  }

  private async groupOf(
    tx: Tx,
    organizationId: string,
    transactionId: string,
  ): Promise<Transaction[]> {
    const transaction = await this.findTransaction(tx, organizationId, transactionId);
    if (!transaction.transferGroupId) return [transaction];
    return tx.transaction.findMany({
      where: { organizationId, transferGroupId: transaction.transferGroupId },
      orderBy: { direction: 'desc' },
    });
  }

  private async findTransaction(
    tx: Tx,
    organizationId: string,
    transactionId: string,
  ): Promise<Transaction> {
    const transaction = await tx.transaction.findFirst({
      where: { id: transactionId, organizationId },
    });
    if (!transaction) throw transactionNotFound();
    return transaction;
  }

  private async findAccount(
    tx: Tx,
    organizationId: string,
    accountId: string,
  ): Promise<FinancialAccount> {
    const account = await tx.financialAccount.findFirst({
      where: { id: accountId, organizationId },
    });
    if (!account) throw notFound('ACCOUNT_NOT_FOUND', 'Compte financier introuvable');
    return account;
  }

  private async checkCategory(
    tx: Tx,
    organizationId: string,
    type: Transaction['type'],
    categoryId: string | null,
  ) {
    if (!categoryId) return;
    const category = await tx.category.findFirst({ where: { id: categoryId, organizationId } });
    if (!category) throw notFound('CATEGORY_NOT_FOUND', 'Catégorie introuvable');
    this.check(
      checkCategory({
        type,
        category: { kind: category.kind, archived: category.archivedAt !== null },
      }),
    );
  }

  private async checkCounterparty(
    tx: Tx,
    organizationId: string,
    type: Transaction['type'],
    counterpartyId: string | null,
  ) {
    if (!counterpartyId) return;
    if (type !== 'INCOME' && type !== 'EXPENSE') throw linkedRule('COUNTERPARTY_NOT_ALLOWED');
    const counterparty = await tx.counterparty.findFirst({
      where: { id: counterpartyId, organizationId },
    });
    if (!counterparty) throw notFound('COUNTERPARTY_NOT_FOUND', 'Tiers introuvable');
    const violation = checkCounterpartyRule({
      expected: expectedCounterpartyKind(type),
      counterparty: { kind: counterparty.kind, archived: counterparty.archivedAt !== null },
    });
    if (violation === 'COUNTERPARTY_KIND_MISMATCH' || violation === 'COUNTERPARTY_ARCHIVED') {
      throw linkedRule(violation);
    }
  }

  /** Après un changement de statut, recalcule le payé des factures réglées par ces écritures. */
  private async syncPaidAmounts(tx: Tx, members: readonly { id: string }[]): Promise<void> {
    await recomputePaidAmounts(
      tx,
      await documentsPaidBy(
        tx,
        members.map((m) => m.id),
      ),
    );
  }

  private accountShape(account: FinancialAccount) {
    return {
      isActive: account.isActive,
      openingBalanceDate: toBusinessDate(account.openingBalanceDate),
    };
  }

  private assertCanValidate(membership: CurrentMembershipContext): void {
    if (!hasPermission(membership.role, Permission.TRANSACTIONS_VALIDATE)) {
      throw new AppException(
        'FORBIDDEN',
        'Votre rôle ne permet pas de valider des transactions',
        HttpStatus.FORBIDDEN,
      );
    }
  }

  private check(violation: TransactionRuleViolation | null): void {
    if (violation) throw rule(violation);
  }
}
