import { HttpStatus, Injectable } from '@nestjs/common';
import {
  type ImportBatchDto,
  type ImportMappingDto,
  type importMappingSchema,
  type ImportRowDto,
  type ImportRowError,
  type ImportRowListDto,
  type importRowsQuerySchema,
  type ImportRowWarning,
  type ImportSummaryDto,
  MAX_IMPORT_FILE_BYTES,
  MAX_IMPORT_ROWS,
} from '@financepilot/contracts';
import { type ImportBatch, type ImportRow, Prisma } from '@prisma/client';
import { type z } from 'zod';
import {
  type AuthenticatedUser,
  type CurrentMembershipContext,
} from '../../common/auth/decorators';
import { toBusinessDate } from '../../common/dates/business-date';
import { AppException } from '../../common/errors/app-exception';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { computeDedupHash } from '../transactions/domain/dedup-hash';
import {
  type NormalizedRow,
  lookupKey,
  type Lookup,
  normalizeRow,
  suggestMapping,
} from './domain/normalize';
import { type Cell, detectFormat, FileReadError, readCsv, readXlsx } from './domain/read-file';

type MappingInput = z.output<typeof importMappingSchema>;
type RowsQuery = z.output<typeof importRowsQuerySchema>;
type Tx = Prisma.TransactionClient;

/** Ce qui est stocké dans import_rows.normalized. */
interface StoredNormalized {
  date: string;
  description: string;
  amount: string;
  direction: 'IN' | 'OUT';
  reference: string | null;
  category: Lookup | null;
  counterparty: Lookup | null;
  dedupHash: string;
  warnings: ImportRowWarning[];
}

const SAMPLE_SIZE = 5;
const batchInclude = { account: { select: { id: true, name: true, currency: true } } } as const;
type BatchRow = Prisma.ImportBatchGetPayload<{ include: typeof batchInclude }>;

const notFound = () =>
  new AppException('IMPORT_NOT_FOUND', 'Import introuvable', HttpStatus.NOT_FOUND);
const wrongStatus = (message: string) =>
  new AppException('IMPORT_WRONG_STATUS', message, HttpStatus.CONFLICT);
const json = (value: unknown) => value as Prisma.InputJsonValue;

@Injectable()
export class ImportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // -------------------------------------------------------------------------
  // Étapes 1-2 : lecture du fichier et détection des colonnes
  // -------------------------------------------------------------------------

  async upload(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    file: { originalname: string; buffer: Buffer; size: number } | undefined,
  ): Promise<ImportBatchDto> {
    if (!file || file.size === 0) {
      throw new AppException('FILE_EMPTY', 'Aucun fichier reçu', HttpStatus.BAD_REQUEST);
    }
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      throw new AppException(
        'FILE_TOO_LARGE',
        'Fichier trop volumineux (5 Mo au plus)',
        HttpStatus.PAYLOAD_TOO_LARGE,
      );
    }
    const format = detectFormat(file.buffer);
    let table;
    try {
      table =
        format === 'XLSX'
          ? await readXlsx(file.buffer, MAX_IMPORT_ROWS)
          : readCsv(file.buffer, MAX_IMPORT_ROWS);
    } catch (error) {
      if (error instanceof FileReadError) {
        throw new AppException(error.code, error.message, HttpStatus.BAD_REQUEST);
      }
      throw error;
    }
    const fileName = file.originalname.slice(0, 255) || 'import';
    const batch = await this.prisma.$transaction(async (tx) => {
      const created = await tx.importBatch.create({
        data: {
          organizationId: membership.organizationId,
          fileName,
          format,
          headers: table.headers,
          rowCount: table.rows.length,
          createdById: actor.userId,
        },
        include: batchInclude,
      });
      await tx.importRow.createMany({
        data: table.rows.map((row) => ({
          organizationId: membership.organizationId,
          batchId: created.id,
          rowNumber: row.rowNumber,
          raw: json(row.cells),
        })),
      });
      await this.audit.record(
        {
          organizationId: membership.organizationId,
          actorUserId: actor.userId,
          action: 'import.created',
          entityType: 'import',
          entityId: created.id,
          after: { fileName, format, rows: table.rows.length },
        },
        tx,
      );
      return created;
    });
    return this.toDto(
      batch,
      table.rows.slice(0, SAMPLE_SIZE).map((r) => r.cells),
      null,
    );
  }

  async list(organizationId: string): Promise<ImportBatchDto[]> {
    const batches = await this.prisma.importBatch.findMany({
      where: { organizationId, status: { not: 'CANCELLED' } },
      include: batchInclude,
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    return Promise.all(
      batches.map(async (batch) => this.toDto(batch, [], await this.summary(this.prisma, batch))),
    );
  }

  async get(organizationId: string, importId: string): Promise<ImportBatchDto> {
    const batch = await this.find(this.prisma, organizationId, importId);
    const sample = await this.prisma.importRow.findMany({
      where: { batchId: batch.id },
      orderBy: { rowNumber: 'asc' },
      take: SAMPLE_SIZE,
      select: { raw: true },
    });
    return this.toDto(
      batch,
      sample.map((r) => r.raw as Cell[]),
      await this.summary(this.prisma, batch),
    );
  }

  // -------------------------------------------------------------------------
  // Étapes 3-6 : association, prévisualisation, validation, doublons
  // -------------------------------------------------------------------------

  async applyMapping(
    membership: CurrentMembershipContext,
    importId: string,
    input: MappingInput,
  ): Promise<ImportBatchDto> {
    const organizationId = membership.organizationId;
    const batch = await this.prisma.$transaction(
      async (tx) => {
        const batch = await this.find(tx, organizationId, importId);
        if (batch.status !== 'PARSED' && batch.status !== 'PREVIEWED') {
          throw wrongStatus('Cet import est terminé ou annulé');
        }
        const width = (batch.headers as string[]).length;
        const used = Object.values(input.columns).filter(
          (c): c is number => c !== null && c !== undefined,
        );
        if (used.some((c) => c >= width)) {
          throw new AppException(
            'VALIDATION_FAILED',
            'Colonne inexistante dans le fichier',
            HttpStatus.BAD_REQUEST,
          );
        }
        const account = await tx.financialAccount.findFirst({
          where: { id: input.accountId, organizationId },
        });
        if (!account)
          throw new AppException(
            'ACCOUNT_NOT_FOUND',
            'Compte financier introuvable',
            HttpStatus.NOT_FOUND,
          );
        if (!account.isActive)
          throw new AppException(
            'ACCOUNT_INACTIVE',
            'Ce compte est désactivé',
            HttpStatus.BAD_REQUEST,
          );

        const mapping: ImportMappingDto = { ...input, columns: { ...input.columns } };
        const ctx = {
          mapping,
          openingBalanceDate: toBusinessDate(account.openingBalanceDate),
          ...(await this.lookups(tx, organizationId)),
        };
        const rows = await tx.importRow.findMany({
          where: { batchId: batch.id },
          orderBy: { rowNumber: 'asc' },
          select: { id: true, rowNumber: true, raw: true },
        });

        const results = rows.map((row) => {
          const result = normalizeRow(row.raw as Cell[], ctx);
          const hash = result.row ? this.hashOf(account.id, result.row) : null;
          return { row, result, hash };
        });

        // Doublons : transactions existantes (non annulées) de même empreinte, puis lignes répétées du fichier.
        const hashes = [...new Set(results.flatMap((r) => (r.hash ? [r.hash] : [])))];
        const existing = new Map<string, string>();
        for (let i = 0; i < hashes.length; i += 1000) {
          const found = await tx.transaction.findMany({
            where: {
              organizationId,
              dedupHash: { in: hashes.slice(i, i + 1000) },
              status: { not: 'VOIDED' },
            },
            select: { id: true, dedupHash: true },
          });
          for (const t of found) existing.set(t.dedupHash, t.id);
        }
        const seen = new Map<string, number>();

        // Une seule requête : mise à jour de toutes les lignes à partir de tableaux.
        const updates = results.map(({ row, result, hash }) => {
          const duplicateOfTransactionId = hash ? (existing.get(hash) ?? null) : null;
          const duplicateOfRow =
            hash && !duplicateOfTransactionId ? (seen.get(hash) ?? null) : null;
          if (hash && !seen.has(hash)) seen.set(hash, row.rowNumber);
          const normalized: StoredNormalized | null =
            result.row && hash
              ? { ...result.row, dedupHash: hash, warnings: result.warnings }
              : null;
          return {
            id: row.id,
            normalized: normalized ? JSON.stringify(normalized) : null,
            errors: JSON.stringify(result.errors),
            duplicateOfTransactionId,
            duplicateOfRow,
            // Un doublon probable est écarté par défaut ; l'utilisateur peut décider de l'importer.
            decision: duplicateOfTransactionId || duplicateOfRow ? 'SKIP' : 'IMPORT',
          };
        });
        await tx.$executeRaw`
          UPDATE import_rows r SET
            normalized = u.normalized::jsonb,
            errors = u.errors::jsonb,
            duplicate_of_transaction_id = u.dup_tx::uuid,
            duplicate_of_row = u.dup_row,
            decision = u.decision::"ImportDecision"
          FROM unnest(
            ${updates.map((u) => u.id)}::uuid[],
            ${updates.map((u) => u.normalized)}::text[],
            ${updates.map((u) => u.errors)}::text[],
            ${updates.map((u) => u.duplicateOfTransactionId)}::text[],
            ${updates.map((u) => u.duplicateOfRow)}::int[],
            ${updates.map((u) => u.decision)}::text[]
          ) AS u(id, normalized, errors, dup_tx, dup_row, decision)
          WHERE r.id = u.id`;

        return tx.importBatch.update({
          where: { id: batch.id },
          data: { status: 'PREVIEWED', accountId: account.id, settings: json(mapping) },
          include: batchInclude,
        });
      },
      { timeout: 60_000 },
    );
    return this.get(organizationId, batch.id);
  }

  async rows(
    organizationId: string,
    importId: string,
    query: RowsQuery,
  ): Promise<ImportRowListDto> {
    const batch = await this.find(this.prisma, organizationId, importId);
    const where: Prisma.ImportRowWhereInput = { batchId: batch.id };
    const noErrors = { errors: { equals: [] } } satisfies Prisma.ImportRowWhereInput;
    if (query.filter === 'valid') Object.assign(where, noErrors);
    if (query.filter === 'invalid') Object.assign(where, { NOT: noErrors });
    if (query.filter === 'duplicates') {
      Object.assign(where, noErrors, {
        OR: [{ duplicateOfTransactionId: { not: null } }, { duplicateOfRow: { not: null } }],
      });
    }
    const [total, rows] = await this.prisma.$transaction([
      this.prisma.importRow.count({ where }),
      this.prisma.importRow.findMany({
        where,
        orderBy: { rowNumber: 'asc' },
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
      }),
    ]);
    return {
      data: rows.map(toRowDto),
      meta: { page: query.page, pageSize: query.pageSize, total },
    };
  }

  async decide(
    organizationId: string,
    importId: string,
    rowId: string,
    decision: 'IMPORT' | 'SKIP',
  ): Promise<ImportRowDto> {
    const batch = await this.find(this.prisma, organizationId, importId);
    if (batch.status !== 'PREVIEWED')
      throw wrongStatus('Les décisions se prennent avant la confirmation');
    const row = await this.prisma.importRow.findFirst({ where: { id: rowId, batchId: batch.id } });
    if (!row)
      throw new AppException('IMPORT_ROW_NOT_FOUND', 'Ligne introuvable', HttpStatus.NOT_FOUND);
    if ((row.errors as ImportRowError[]).length > 0) {
      throw new AppException(
        'IMPORT_ROW_INVALID',
        'Une ligne en erreur ne peut pas être importée',
        HttpStatus.BAD_REQUEST,
      );
    }
    return toRowDto(
      await this.prisma.importRow.update({ where: { id: row.id }, data: { decision } }),
    );
  }

  // -------------------------------------------------------------------------
  // Étapes 7-8 : confirmation et rapport
  // -------------------------------------------------------------------------

  /**
   * Crée les transactions des lignes valides retenues, en brouillon (arbitrage A8) : elles ne
   * comptent dans les soldes et les indicateurs qu'une fois validées. Tout ou rien.
   */
  async commit(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    importId: string,
  ): Promise<ImportBatchDto> {
    const organizationId = membership.organizationId;
    await this.prisma.$transaction(
      async (tx) => {
        const batch = await this.find(tx, organizationId, importId);
        // Verrou : deux confirmations simultanées ne créent pas deux fois les transactions.
        const locked = await tx.importBatch.updateMany({
          where: { id: batch.id, status: 'PREVIEWED' },
          data: { status: 'COMPLETED', completedAt: new Date() },
        });
        if (locked.count !== 1)
          throw wrongStatus(
            'Vérifiez d’abord l’association des colonnes, ou l’import est déjà terminé',
          );
        if (!batch.account?.id) throw wrongStatus('Aucun compte associé');
        const account = await tx.financialAccount.findFirstOrThrow({
          where: { id: batch.account.id },
        });
        if (!account.isActive)
          throw new AppException(
            'ACCOUNT_INACTIVE',
            'Ce compte est désactivé',
            HttpStatus.BAD_REQUEST,
          );

        const rows = await tx.importRow.findMany({
          where: {
            batchId: batch.id,
            decision: 'IMPORT',
            errors: { equals: [] },
            normalized: { not: Prisma.AnyNull },
          },
          orderBy: { rowNumber: 'asc' },
        });
        const created = await tx.transaction.createManyAndReturn({
          data: rows.map((row) => {
            const n = row.normalized as unknown as StoredNormalized;
            return {
              organizationId,
              accountId: account.id,
              date: new Date(`${n.date}T00:00:00Z`),
              description: n.description,
              amount: n.amount,
              direction: n.direction,
              currency: account.currency,
              type: n.direction === 'IN' ? ('INCOME' as const) : ('EXPENSE' as const),
              categoryId: n.category?.id ?? null,
              counterpartyId: n.counterparty?.id ?? null,
              externalRef: n.reference,
              dedupHash: n.dedupHash,
              source: 'IMPORT' as const,
              importBatchId: batch.id,
              createdById: actor.userId,
            };
          }),
          select: { id: true },
        });
        if (created.length > 0) {
          await tx.$executeRaw`
            UPDATE import_rows r SET transaction_id = u.tx
            FROM unnest(${rows.map((r) => r.id)}::uuid[], ${created.map((c) => c.id)}::uuid[]) AS u(id, tx)
            WHERE r.id = u.id`;
        }
        await tx.importBatch.update({
          where: { id: batch.id },
          data: { importedCount: created.length },
        });
        await this.audit.recordMany(
          created.map((c, i) => ({
            organizationId,
            actorUserId: actor.userId,
            action: 'transaction.created',
            entityType: 'transaction',
            entityId: c.id,
            after: { source: 'IMPORT', importId: batch.id, row: rows[i]?.rowNumber ?? null },
          })),
          tx,
        );
        await this.audit.record(
          {
            organizationId,
            actorUserId: actor.userId,
            action: 'import.completed',
            entityType: 'import',
            entityId: batch.id,
            after: { imported: created.length, rows: batch.rowCount, accountId: account.id },
          },
          tx,
        );
      },
      { timeout: 60_000 },
    );
    return this.get(organizationId, importId);
  }

  /** Valide en une fois les brouillons d'un import terminé. */
  async validateTransactions(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    importId: string,
  ) {
    const organizationId = membership.organizationId;
    const count = await this.prisma.$transaction(async (tx) => {
      const batch = await this.find(tx, organizationId, importId);
      if (batch.status !== 'COMPLETED') throw wrongStatus('L’import doit être terminé');
      const drafts = await tx.transaction.findMany({
        where: { organizationId, importBatchId: batch.id, status: 'DRAFT' },
        select: { id: true, account: { select: { isActive: true } } },
      });
      if (drafts.some((d) => !d.account.isActive)) {
        throw new AppException(
          'ACCOUNT_INACTIVE',
          'Ce compte est désactivé',
          HttpStatus.BAD_REQUEST,
        );
      }
      const result = await tx.transaction.updateMany({
        where: { id: { in: drafts.map((d) => d.id) }, status: 'DRAFT' },
        data: {
          status: 'VALIDATED',
          validatedAt: new Date(),
          validatedById: actor.userId,
          version: { increment: 1 },
        },
      });
      await this.audit.recordMany(
        drafts.map((d) => ({
          organizationId,
          actorUserId: actor.userId,
          action: 'transaction.validated',
          entityType: 'transaction',
          entityId: d.id,
          before: { status: 'DRAFT' },
          after: { status: 'VALIDATED' },
        })),
        tx,
      );
      return result.count;
    });
    return { validated: count };
  }

  /** Abandonne un import non confirmé : ses lignes (données du fichier) sont supprimées. */
  async cancel(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    importId: string,
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const batch = await this.find(tx, membership.organizationId, importId);
      if (batch.status === 'COMPLETED')
        throw wrongStatus('Un import terminé ne s’annule pas : annulez ses transactions');
      await tx.importRow.deleteMany({ where: { batchId: batch.id } });
      await tx.importBatch.update({ where: { id: batch.id }, data: { status: 'CANCELLED' } });
      await this.audit.record(
        {
          organizationId: membership.organizationId,
          actorUserId: actor.userId,
          action: 'import.cancelled',
          entityType: 'import',
          entityId: batch.id,
        },
        tx,
      );
    });
  }

  /** Rapport ligne par ligne : importée, écartée (doublon) ou rejetée (erreurs). */
  async reportRows(organizationId: string, importId: string) {
    const batch = await this.find(this.prisma, organizationId, importId);
    const rows = await this.prisma.importRow.findMany({
      where: { batchId: batch.id },
      orderBy: { rowNumber: 'asc' },
    });
    return { batch, rows: rows.map(toRowDto) };
  }

  // -------------------------------------------------------------------------
  // Outils internes
  // -------------------------------------------------------------------------

  private hashOf(accountId: string, row: NormalizedRow): string {
    return computeDedupHash({
      accountId,
      date: row.date,
      amount: row.amount,
      direction: row.direction,
      description: row.description,
      externalRef: row.reference,
    });
  }

  private async lookups(tx: Tx, organizationId: string) {
    const [categories, parties] = await Promise.all([
      tx.category.findMany({
        where: { organizationId, archivedAt: null },
        select: { id: true, name: true, kind: true },
      }),
      tx.counterparty.findMany({
        where: { organizationId, archivedAt: null },
        select: { id: true, name: true, kind: true },
      }),
    ]);
    const index = <K extends string>(items: { id: string; name: string; kind: K }[], kind: K) =>
      new Map(
        items
          .filter((i) => i.kind === kind)
          .map((i) => [lookupKey(i.name), { id: i.id, name: i.name }]),
      );
    return {
      categories: { INCOME: index(categories, 'INCOME'), EXPENSE: index(categories, 'EXPENSE') },
      counterparties: {
        CUSTOMER: index(parties, 'CUSTOMER'),
        SUPPLIER: index(parties, 'SUPPLIER'),
      },
    };
  }

  private async find(
    tx: Tx | PrismaService,
    organizationId: string,
    importId: string,
  ): Promise<BatchRow> {
    const batch = await tx.importBatch.findFirst({
      where: { id: importId, organizationId },
      include: batchInclude,
    });
    if (!batch || batch.status === 'CANCELLED') throw notFound();
    return batch;
  }

  private async summary(
    client: Tx | PrismaService,
    batch: ImportBatch,
  ): Promise<ImportSummaryDto | null> {
    if (batch.status === 'PARSED') return null;
    const [row] = await client.$queryRaw<
      { valid: number; invalid: number; duplicates: number; toImport: number }[]
    >`
      SELECT
        COUNT(*) FILTER (WHERE errors = '[]'::jsonb)::int AS valid,
        COUNT(*) FILTER (WHERE errors <> '[]'::jsonb)::int AS invalid,
        COUNT(*) FILTER (WHERE errors = '[]'::jsonb
          AND (duplicate_of_transaction_id IS NOT NULL OR duplicate_of_row IS NOT NULL))::int AS duplicates,
        COUNT(*) FILTER (WHERE errors = '[]'::jsonb AND decision = 'IMPORT')::int AS "toImport"
      FROM import_rows WHERE batch_id = ${batch.id}::uuid`;
    return {
      valid: row?.valid ?? 0,
      invalid: row?.invalid ?? 0,
      duplicates: row?.duplicates ?? 0,
      toImport: row?.toImport ?? 0,
      imported: batch.importedCount,
    };
  }

  private toDto(
    batch: BatchRow,
    sample: Cell[][],
    summary: ImportSummaryDto | null,
  ): ImportBatchDto {
    const headers = batch.headers as string[];
    return {
      id: batch.id,
      fileName: batch.fileName,
      format: batch.format,
      status: batch.status,
      headers,
      rowCount: batch.rowCount,
      account: batch.account,
      mapping: (batch.settings as ImportMappingDto | null) ?? null,
      suggestion: suggestMapping(headers, sample),
      sample: sample.map((cells) => cells.map(cellText)),
      summary,
      createdAt: batch.createdAt.toISOString(),
      completedAt: batch.completedAt?.toISOString() ?? null,
    };
  }
}

export function cellText(cell: Cell): string | null {
  return cell === null ? null : String(cell);
}

function toRowDto(row: ImportRow): ImportRowDto {
  const n = row.normalized as unknown as StoredNormalized | null;
  return {
    id: row.id,
    rowNumber: row.rowNumber,
    raw: (row.raw as Cell[]).map(cellText),
    normalized: n
      ? {
          date: n.date,
          description: n.description,
          amount: n.amount,
          direction: n.direction,
          reference: n.reference,
          category: n.category?.name ?? null,
          counterparty: n.counterparty?.name ?? null,
        }
      : null,
    errors: row.errors as ImportRowError[],
    warnings: n?.warnings ?? [],
    duplicate:
      row.duplicateOfTransactionId || row.duplicateOfRow
        ? { transactionId: row.duplicateOfTransactionId, row: row.duplicateOfRow }
        : null,
    decision: row.decision,
    transactionId: row.transactionId,
  };
}
