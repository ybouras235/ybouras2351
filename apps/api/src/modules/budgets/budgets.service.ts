import { HttpStatus, Injectable } from '@nestjs/common';
import {
  BUDGET_PERIOD_COUNT,
  type BudgetAlertDto,
  type BudgetCellDto,
  type BudgetDetailDto,
  type budgetLinesSchema,
  type BudgetLineDto,
  type BudgetPeriodDto,
  type BudgetSummaryDto,
  type createBudgetSchema,
  type updateBudgetSchema,
} from '@financepilot/contracts';
import { Decimal, Money, sum } from '@financepilot/money';
import { type Budget, type Prisma } from '@prisma/client';
import { type z } from 'zod';
import {
  type AuthenticatedUser,
  type CurrentMembershipContext,
} from '../../common/auth/decorators';
import { fromBusinessDate, toBusinessDate, todayIn } from '../../common/dates/business-date';
import { AppException } from '../../common/errors/app-exception';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService, changedFields } from '../audit/audit.service';
import { engagementRows, loadRateBook } from '../dashboard/domain/sources';
import {
  budgetPeriods,
  type BudgetRuleViolation,
  checkLineCategories,
  compareCell,
  periodIndexOf,
} from './domain/budget-rules';

type CreateInput = z.output<typeof createBudgetSchema>;
type UpdateInput = z.output<typeof updateBudgetSchema>;
type LinesInput = z.output<typeof budgetLinesSchema>;
type Tx = Prisma.TransactionClient | PrismaService;

const RULE_ERRORS: Record<BudgetRuleViolation, [string, HttpStatus]> = {
  BUDGET_NOT_DRAFT: [
    'Seul un brouillon se modifie ainsi : révisez le budget actif',
    HttpStatus.CONFLICT,
  ],
  BUDGET_NOT_ACTIVE: ['Seul un budget actif peut être révisé ou archivé', HttpStatus.CONFLICT],
  BUDGET_PERIODS_MISMATCH: [
    'Chaque ligne doit avoir un montant par période',
    HttpStatus.BAD_REQUEST,
  ],
  BUDGET_PARENT_AND_CHILD: [
    'Budgétez une catégorie ou ses sous-catégories, pas les deux',
    HttpStatus.BAD_REQUEST,
  ],
};
const rule = (violation: BudgetRuleViolation) =>
  new AppException(violation, ...RULE_ERRORS[violation]);
const notFound = () =>
  new AppException('BUDGET_NOT_FOUND', 'Budget introuvable', HttpStatus.NOT_FOUND);
const concurrent = () =>
  new AppException(
    'CONCURRENT_UPDATE',
    'Le budget a été modifié entre-temps : rechargez-le',
    HttpStatus.CONFLICT,
  );

const endOf = (periods: readonly BudgetPeriodDto[]) => periods.at(-1)?.end ?? '';

interface Comparison {
  periods: BudgetPeriodDto[];
  currentPeriod: number | null;
  lines: BudgetLineDto[];
  totals: { INCOME: BudgetCellDto[]; EXPENSE: BudgetCellDto[] };
  totalsAll: { INCOME: BudgetCellDto; EXPENSE: BudgetCellDto };
  unconvertedCurrencies: string[];
}

@Injectable()
export class BudgetsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // -------------------------------------------------------------------------
  // Lecture
  // -------------------------------------------------------------------------

  async list(organizationId: string, includeArchived: boolean): Promise<BudgetSummaryDto[]> {
    const budgets = await this.prisma.budget.findMany({
      where: { organizationId, ...(includeArchived ? {} : { status: { not: 'ARCHIVED' } }) },
      orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
    });
    return Promise.all(budgets.map(async (b) => this.summary(b, await this.compare(b))));
  }

  async get(organizationId: string, budgetId: string): Promise<BudgetDetailDto> {
    const budget = await this.find(this.prisma, organizationId, budgetId);
    const comparison = await this.compare(budget);
    return { ...this.summary(budget, comparison), ...comparison };
  }

  /** Lignes en alerte sur la période en cours des budgets actifs (dépassements et seuils atteints). */
  async alerts(organizationId: string): Promise<BudgetAlertDto[]> {
    const budgets = await this.prisma.budget.findMany({
      where: { organizationId, status: 'ACTIVE' },
    });
    const alerts: BudgetAlertDto[] = [];
    for (const budget of budgets) {
      const comparison = await this.compare(budget);
      if (comparison.currentPeriod === null) continue;
      const period = comparison.periods[comparison.currentPeriod];
      if (!period) continue;
      for (const line of comparison.lines) {
        const cell = line.periods[comparison.currentPeriod];
        if (cell && cell.status !== 'ON_TRACK') {
          alerts.push({
            budget: { id: budget.id, name: budget.name },
            category: { id: line.category.id, name: line.category.name, kind: line.category.kind },
            period,
            cell,
          });
        }
      }
    }
    // Dépassements d'abord, puis les écarts les plus importants.
    return alerts.sort((a, b) =>
      a.cell.status !== b.cell.status
        ? a.cell.status === 'OVER'
          ? -1
          : 1
        : new Decimal(b.cell.variance).comparedTo(a.cell.variance),
    );
  }

  // -------------------------------------------------------------------------
  // Écriture
  // -------------------------------------------------------------------------

  async create(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    input: CreateInput,
  ): Promise<BudgetDetailDto> {
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: membership.organizationId },
      select: { baseCurrency: true },
    });
    const budget = await this.prisma.$transaction(async (tx) => {
      const created = await tx.budget.create({
        data: {
          organizationId: membership.organizationId,
          name: input.name,
          periodicity: input.periodicity,
          startDate: fromBusinessDate(input.startDate),
          currency: organization.baseCurrency,
          alertThresholdPercent: input.alertThresholdPercent,
          createdById: actor.userId,
        },
      });
      await this.record(tx, actor, membership, 'budget.created', created.id, undefined, {
        name: created.name,
        periodicity: created.periodicity,
        startDate: input.startDate,
      });
      return created;
    });
    return this.get(membership.organizationId, budget.id);
  }

  async update(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    budgetId: string,
    input: UpdateInput,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const before = await this.find(tx, membership.organizationId, budgetId);
      if (before.status === 'ARCHIVED') throw rule('BUDGET_NOT_ACTIVE');
      const result = await tx.budget.updateMany({
        where: { id: before.id, version: input.version },
        data: {
          ...(input.name !== undefined ? { name: input.name } : {}),
          ...(input.alertThresholdPercent !== undefined
            ? { alertThresholdPercent: input.alertThresholdPercent }
            : {}),
          version: { increment: 1 },
        },
      });
      if (result.count !== 1) throw concurrent();
      const after = await tx.budget.findUniqueOrThrow({ where: { id: before.id } });
      const pick = (b: Budget) => ({
        name: b.name,
        alertThresholdPercent: b.alertThresholdPercent,
      });
      const diff = changedFields(pick(before), pick(after));
      if (diff)
        await this.record(
          tx,
          actor,
          membership,
          'budget.updated',
          before.id,
          diff.before,
          diff.after,
        );
    });
    return this.get(membership.organizationId, budgetId);
  }

  /** Remplace toutes les lignes d'un brouillon : une liste de montants par catégorie et par période. */
  async setLines(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    budgetId: string,
    input: LinesInput,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const budget = await this.find(tx, membership.organizationId, budgetId);
      if (budget.status !== 'DRAFT') throw rule('BUDGET_NOT_DRAFT');
      const count = BUDGET_PERIOD_COUNT[budget.periodicity];
      if (input.lines.some((l) => l.amounts.length !== count))
        throw rule('BUDGET_PERIODS_MISMATCH');
      const ids = input.lines.map((l) => l.categoryId);
      const categories = await tx.category.findMany({
        where: { organizationId: membership.organizationId, id: { in: ids } },
        select: { id: true, parentId: true, archivedAt: true },
      });
      if (categories.length !== ids.length) {
        throw new AppException('CATEGORY_NOT_FOUND', 'Catégorie introuvable', HttpStatus.NOT_FOUND);
      }
      if (categories.some((c) => c.archivedAt)) {
        throw new AppException(
          'CATEGORY_ARCHIVED',
          'Cette catégorie est archivée',
          HttpStatus.BAD_REQUEST,
        );
      }
      const violation = checkLineCategories(categories);
      if (violation) throw rule(violation);
      const locked = await tx.budget.updateMany({
        where: { id: budget.id, version: input.version, status: 'DRAFT' },
        data: { version: { increment: 1 } },
      });
      if (locked.count !== 1) throw concurrent();

      await tx.budgetLine.deleteMany({ where: { budgetId: budget.id } });
      await tx.budgetLine.createMany({
        data: input.lines.flatMap((line) =>
          line.amounts.map((amount, periodIndex) => ({
            organizationId: membership.organizationId,
            budgetId: budget.id,
            categoryId: line.categoryId,
            periodIndex,
            amount: Money.of(amount, budget.currency).toStorageString(),
          })),
        ),
      });
      await this.record(tx, actor, membership, 'budget.lines_updated', budget.id, undefined, {
        categories: input.lines.length,
      });
    });
    return this.get(membership.organizationId, budgetId);
  }

  /** Active un brouillon ; s'il révise un budget actif, celui-ci est archivé. */
  async activate(actor: AuthenticatedUser, membership: CurrentMembershipContext, budgetId: string) {
    await this.prisma.$transaction(async (tx) => {
      const budget = await this.find(tx, membership.organizationId, budgetId);
      if (budget.status !== 'DRAFT') throw rule('BUDGET_NOT_DRAFT');
      await tx.budget.update({
        where: { id: budget.id },
        data: { status: 'ACTIVE', activatedAt: new Date(), version: { increment: 1 } },
      });
      if (budget.revisionOfId) {
        await tx.budget.updateMany({
          where: {
            id: budget.revisionOfId,
            organizationId: membership.organizationId,
            status: 'ACTIVE',
          },
          data: { status: 'ARCHIVED', archivedAt: new Date(), version: { increment: 1 } },
        });
      }
      await this.record(
        tx,
        actor,
        membership,
        'budget.activated',
        budget.id,
        { status: 'DRAFT' },
        {
          status: 'ACTIVE',
          ...(budget.revisionOfId ? { archived: budget.revisionOfId } : {}),
        },
      );
    });
    return this.get(membership.organizationId, budgetId);
  }

  async archive(actor: AuthenticatedUser, membership: CurrentMembershipContext, budgetId: string) {
    await this.prisma.$transaction(async (tx) => {
      const budget = await this.find(tx, membership.organizationId, budgetId);
      if (budget.status !== 'ACTIVE') throw rule('BUDGET_NOT_ACTIVE');
      await tx.budget.update({
        where: { id: budget.id },
        data: { status: 'ARCHIVED', archivedAt: new Date(), version: { increment: 1 } },
      });
      await this.record(
        tx,
        actor,
        membership,
        'budget.archived',
        budget.id,
        { status: 'ACTIVE' },
        { status: 'ARCHIVED' },
      );
    });
    return this.get(membership.organizationId, budgetId);
  }

  /** Révision : copie modifiable d'un budget actif, qui le remplacera à son activation. */
  async revise(actor: AuthenticatedUser, membership: CurrentMembershipContext, budgetId: string) {
    const revision = await this.prisma.$transaction(async (tx) => {
      const budget = await this.find(tx, membership.organizationId, budgetId);
      if (budget.status !== 'ACTIVE') throw rule('BUDGET_NOT_ACTIVE');
      const pending = await tx.budget.findFirst({
        where: { revisionOfId: budget.id, status: 'DRAFT' },
      });
      if (pending) return pending;
      const copy = await tx.budget.create({
        data: {
          organizationId: membership.organizationId,
          name: budget.name,
          periodicity: budget.periodicity,
          startDate: budget.startDate,
          currency: budget.currency,
          alertThresholdPercent: budget.alertThresholdPercent,
          revisionOfId: budget.id,
          revisionNumber: budget.revisionNumber + 1,
          createdById: actor.userId,
        },
      });
      const lines = await tx.budgetLine.findMany({ where: { budgetId: budget.id } });
      await tx.budgetLine.createMany({
        data: lines.map((l) => ({
          organizationId: l.organizationId,
          budgetId: copy.id,
          categoryId: l.categoryId,
          periodIndex: l.periodIndex,
          amount: l.amount,
        })),
      });
      await this.record(tx, actor, membership, 'budget.revised', copy.id, undefined, {
        revisionOf: budget.id,
        revisionNumber: copy.revisionNumber,
      });
      return copy;
    });
    return this.get(membership.organizationId, revision.id);
  }

  async remove(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    budgetId: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const budget = await this.find(tx, membership.organizationId, budgetId);
      if (budget.status !== 'DRAFT') throw rule('BUDGET_NOT_DRAFT');
      await tx.budget.delete({ where: { id: budget.id } });
      await this.record(
        tx,
        actor,
        membership,
        'budget.deleted',
        budget.id,
        { name: budget.name },
        undefined,
      );
    });
  }

  // -------------------------------------------------------------------------
  // Comparaison budget / réel
  // -------------------------------------------------------------------------

  /**
   * Réel par catégorie budgétée et par période, sur la même base que le tableau de bord
   * (engagement, HT, sans double comptage), converti au taux de la date de chaque montant.
   * Le réel d'une catégorie parente inclut celui de ses sous-catégories.
   */
  private async compare(budget: Budget): Promise<Comparison> {
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: budget.organizationId },
      select: { timezone: true },
    });
    const today = todayIn(organization.timezone);
    const periods = budgetPeriods(toBusinessDate(budget.startDate), budget.periodicity);
    const [lines, rows, book, categories] = await Promise.all([
      this.prisma.budgetLine.findMany({ where: { budgetId: budget.id } }),
      engagementRows(this.prisma, budget.organizationId, periods[0]?.start ?? '', endOf(periods)),
      loadRateBook(this.prisma, budget.organizationId, budget.currency),
      this.prisma.category.findMany({
        where: { organizationId: budget.organizationId },
        select: { id: true, name: true, color: true, kind: true, parentId: true },
      }),
    ]);
    const byId = new Map(categories.map((c) => [c.id, c]));
    const budgeted = new Set(lines.map((l) => l.categoryId));
    const zero = () => Money.zero(budget.currency);

    // Réel : catégorie budgétée elle-même, ou son parent budgété.
    const actual = new Map<string, Money[]>();
    for (const row of rows) {
      if (!row.categoryId) continue;
      const category = byId.get(row.categoryId);
      const target = budgeted.has(row.categoryId)
        ? row.categoryId
        : category?.parentId && budgeted.has(category.parentId)
          ? category.parentId
          : null;
      if (!target || byId.get(target)?.kind !== row.flow) continue;
      const date = toBusinessDate(row.date);
      const index = periodIndexOf(periods, date);
      const value = book.convert(row.amount, row.currency, date);
      if (index === null || !value) continue;
      const cells = actual.get(target) ?? periods.map(zero);
      cells[index] = (cells[index] ?? zero()).plus(value);
      actual.set(target, cells);
    }

    const currentPeriod = periodIndexOf(periods, today);
    const closed = (index: number) => (periods[index]?.end ?? '') < today;
    const cell = (kind: 'INCOME' | 'EXPENSE', b: Money, a: Money, periodClosed: boolean) =>
      compareCell({
        kind,
        budget: b,
        actual: a,
        thresholdPercent: budget.alertThresholdPercent,
        periodClosed,
      });

    const lineDtos: BudgetLineDto[] = [...budgeted]
      .flatMap((categoryId) => {
        const category = byId.get(categoryId);
        if (!category) return [];
        const budgets = periods.map((p) => {
          const line = lines.find((l) => l.categoryId === categoryId && l.periodIndex === p.index);
          return line ? Money.of(line.amount.toFixed(4), budget.currency) : zero();
        });
        const actuals = actual.get(categoryId) ?? periods.map(zero);
        return [
          {
            category,
            periods: periods.map((p) =>
              cell(
                category.kind,
                budgets[p.index] ?? zero(),
                actuals[p.index] ?? zero(),
                closed(p.index),
              ),
            ),
            total: cell(
              category.kind,
              sum(budgets, budget.currency),
              sum(actuals, budget.currency),
              closed(periods.length - 1),
            ),
          },
        ];
      })
      .sort((a, b) =>
        a.category.kind === b.category.kind
          ? a.category.name.localeCompare(b.category.name)
          : a.category.kind === 'INCOME'
            ? -1
            : 1,
      );

    const totalFor = (
      kind: 'INCOME' | 'EXPENSE',
      pick: (l: BudgetLineDto) => BudgetCellDto | undefined,
      periodClosed: boolean,
    ) => {
      const of = (key: 'budget' | 'actual') =>
        sum(
          lineDtos
            .filter((l) => l.category.kind === kind)
            .map((l) => Money.of(pick(l)?.[key] ?? '0', budget.currency)),
          budget.currency,
        );
      return cell(kind, of('budget'), of('actual'), periodClosed);
    };

    return {
      periods,
      currentPeriod,
      lines: lineDtos,
      totals: {
        INCOME: periods.map((p) => totalFor('INCOME', (l) => l.periods[p.index], closed(p.index))),
        EXPENSE: periods.map((p) =>
          totalFor('EXPENSE', (l) => l.periods[p.index], closed(p.index)),
        ),
      },
      totalsAll: {
        INCOME: totalFor('INCOME', (l) => l.total, closed(periods.length - 1)),
        EXPENSE: totalFor('EXPENSE', (l) => l.total, closed(periods.length - 1)),
      },
      unconvertedCurrencies: book.unconvertedCurrencies,
    };
  }

  private summary(budget: Budget, comparison: Comparison): BudgetSummaryDto {
    const current = comparison.currentPeriod;
    return {
      id: budget.id,
      name: budget.name,
      periodicity: budget.periodicity,
      startDate: toBusinessDate(budget.startDate),
      endDate: endOf(comparison.periods),
      status: budget.status,
      alertThresholdPercent: budget.alertThresholdPercent,
      currency: budget.currency,
      revisionOf: budget.revisionOfId,
      revisionNumber: budget.revisionNumber,
      version: budget.version,
      expenseBudget: comparison.totalsAll.EXPENSE.budget,
      expenseActual: comparison.totalsAll.EXPENSE.actual,
      incomeBudget: comparison.totalsAll.INCOME.budget,
      incomeActual: comparison.totalsAll.INCOME.actual,
      alerts:
        budget.status === 'ACTIVE' && current !== null
          ? comparison.lines.filter((l) => l.periods[current]?.status !== 'ON_TRACK').length
          : 0,
      createdAt: budget.createdAt.toISOString(),
    };
  }

  private async find(tx: Tx, organizationId: string, budgetId: string): Promise<Budget> {
    const budget = await tx.budget.findFirst({ where: { id: budgetId, organizationId } });
    if (!budget) throw notFound();
    return budget;
  }

  private record(
    tx: Tx,
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    action: string,
    entityId: string,
    before: Record<string, unknown> | undefined,
    after: Record<string, unknown> | undefined,
  ) {
    return this.audit.record(
      {
        organizationId: membership.organizationId,
        actorUserId: actor.userId,
        action,
        entityType: 'budget',
        entityId,
        ...(before ? { before: before as Prisma.InputJsonValue } : {}),
        ...(after ? { after: after as Prisma.InputJsonValue } : {}),
      },
      tx,
    );
  }
}
