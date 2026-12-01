import { Injectable } from '@nestjs/common';
import {
  type counterpartyQuerySchema,
  type documentQuerySchema,
  type ExportFormat,
  type ExportLocale,
  type ImportRowDto,
  type transactionQuerySchema,
} from '@financepilot/contracts';
import { type z } from 'zod';
import {
  type AuthenticatedUser,
  type CurrentMembershipContext,
} from '../../common/auth/decorators';
import { PrismaService } from '../../infra/prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { CounterpartiesService } from '../counterparties/counterparties.service';
import { DocumentsService } from '../documents/documents.service';
import { TransactionsService } from '../transactions/transactions.service';
import { EXPORT_LABELS, type ExportLabels } from './domain/labels';
import {
  amount,
  date,
  type ExportCell,
  integer,
  type Sheet,
  text,
  toCsv,
  toXlsx,
} from './domain/spreadsheet';

/** Au-delà, l'export est tronqué et le signale (feuille « Infos »). */
export const MAX_EXPORT_ROWS = 50_000;

export interface ExportFile {
  buffer: Buffer;
  fileName: string;
  contentType: string;
}

const CONTENT_TYPES: Record<ExportFormat, string> = {
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
};

type Options = { format: ExportFormat; locale: ExportLocale };
type TransactionQuery = z.output<typeof transactionQuerySchema>;
type DocumentQuery = z.output<typeof documentQuerySchema>;
type CounterpartyQuery = z.output<typeof counterpartyQuerySchema>;

const signed = (value: string, direction: 'IN' | 'OUT') =>
  direction === 'OUT' ? `-${value}` : value;

@Injectable()
export class ExportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionsService,
    private readonly documents: DocumentsService,
    private readonly counterparties: CounterpartiesService,
  ) {}

  async transactionsFile(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    query: TransactionQuery,
    options: Options,
  ): Promise<ExportFile> {
    const l = EXPORT_LABELS[options.locale];
    const rows = await this.transactions.exportList(
      membership.organizationId,
      query,
      MAX_EXPORT_ROWS,
    );
    const sheet = await this.sheet(
      membership.organizationId,
      l,
      l.sheets.transactions,
      [...l.transactions],
      query,
      rows.map((t): ExportCell[] => [
        date(t.date),
        text(t.description),
        text(l.types[t.type]),
        text(l.transactionStatuses[t.status]),
        amount(signed(t.amount, t.direction)),
        text(t.currency),
        text(
          t.type === 'TRANSFER' && t.counterpartAccount
            ? t.direction === 'OUT'
              ? `${t.account.name} → ${t.counterpartAccount.name}`
              : `${t.counterpartAccount.name} → ${t.account.name}`
            : t.account.name,
        ),
        text(t.category?.name),
        text(t.counterparty?.name),
        text(t.externalRef),
        text(t.document?.reference),
        text(l.sources[t.source]),
        text(t.voidReason),
      ]),
    );
    return this.finish(actor, membership, 'transactions', sheet, options);
  }

  async documentsFile(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    query: DocumentQuery,
    options: Options,
  ): Promise<ExportFile> {
    const l = EXPORT_LABELS[options.locale];
    const rows = await this.documents.exportList(membership.organizationId, query, MAX_EXPORT_ROWS);
    const sheet = await this.sheet(
      membership.organizationId,
      l,
      query.kind ? l.sheets[query.kind] : l.sheets.documents,
      [...l.documents],
      query,
      rows.map((d): ExportCell[] => [
        text(l.kinds[d.kind]),
        text(d.reference),
        text(d.counterparty?.name),
        date(d.issueDate),
        date(d.dueDate),
        text(d.currency),
        amount(d.subtotal),
        amount(d.taxRate),
        amount(d.taxAmount),
        amount(d.total),
        amount(d.paidAmount),
        amount(d.lifecycle === 'ISSUED' ? d.remaining : null),
        text(l.documentStatuses[d.status]),
        integer(d.status === 'OVERDUE' ? d.overdueDays : null),
        text(d.category?.name),
        text(d.description),
      ]),
    );
    return this.finish(
      actor,
      membership,
      query.kind === 'BILL'
        ? 'supplier-invoices'
        : query.kind === 'INVOICE'
          ? 'customer-invoices'
          : 'invoices',
      sheet,
      options,
    );
  }

  async counterpartiesFile(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    query: CounterpartyQuery,
    options: Options,
  ): Promise<ExportFile> {
    const l = EXPORT_LABELS[options.locale];
    const parties = await this.counterparties.list(membership.organizationId, query);
    const rows = parties.flatMap((p) => {
      const base: ExportCell[] = [
        text(l.kinds[p.kind]),
        text(p.name),
        text(p.contactName),
        text(p.email),
        text(p.phone),
        text(p.taxId),
        integer(p.paymentTermsDays),
        text(p.archived ? l.yes : l.no),
      ];
      const amounts = p.stats.amounts.length > 0 ? p.stats.amounts : [null];
      return amounts.map((a): ExportCell[] => [
        ...base,
        text(a?.currency),
        amount(a?.billed),
        amount(a?.paid),
        amount(a?.remaining),
        integer(p.stats.documentCount),
        integer(p.stats.overdueCount),
      ]);
    });
    const sheet = await this.sheet(
      membership.organizationId,
      l,
      query.kind ? l.sheets[query.kind] : l.sheets.counterparties,
      [...l.counterparties],
      query,
      rows,
    );
    return this.finish(
      actor,
      membership,
      query.kind === 'SUPPLIER'
        ? 'suppliers'
        : query.kind === 'CUSTOMER'
          ? 'customers'
          : 'counterparties',
      sheet,
      options,
    );
  }

  /** Fichier modèle d'import : en-têtes reconnus automatiquement et deux lignes d'exemple. */
  async importTemplate(options: Options): Promise<ExportFile> {
    const l = EXPORT_LABELS[options.locale];
    const sheet: Sheet = {
      name: l.sheets.template,
      headers: [...l.template],
      rows: l.templateRows.map((row) => row.map((cell) => text(cell))),
      info: [],
    };
    const buffer =
      options.format === 'xlsx' ? await toXlsx(sheet, options.locale === 'ar') : toCsv(sheet);
    return {
      buffer,
      fileName: `financepilot-modele-import.${options.format}`,
      contentType: CONTENT_TYPES[options.format],
    };
  }

  /** Rapport d'import ligne par ligne (étape 8). */
  async importReport(
    organizationId: string,
    fileName: string,
    rows: ImportRowDto[],
    options: Options,
  ): Promise<ExportFile> {
    const l = EXPORT_LABELS[options.locale];
    const result = (row: ImportRowDto) =>
      row.transactionId
        ? l.rowResults.imported
        : row.errors.length > 0
          ? l.rowResults.rejected
          : row.decision === 'SKIP'
            ? l.rowResults.skipped
            : l.rowResults.pending;
    const sheet = await this.sheet(
      organizationId,
      l,
      l.sheets.report,
      [...l.report],
      { file: fileName },
      rows.map((row): ExportCell[] => [
        integer(row.rowNumber),
        text(result(row)),
        date(row.normalized?.date),
        text(row.normalized?.description ?? row.raw.filter(Boolean).join(' | ')),
        amount(
          row.normalized
            ? signed(row.normalized.amount, row.normalized.direction).replace(/(\.\d{2})00$/, '$1')
            : null,
        ),
        text(row.normalized ? l.directions[row.normalized.direction] : null),
        text(row.errors.join(', ') || null),
        text(row.warnings.join(', ') || null),
        text(row.transactionId),
      ]),
    );
    const buffer =
      options.format === 'xlsx' ? await toXlsx(sheet, options.locale === 'ar') : toCsv(sheet);
    return {
      buffer,
      fileName: `financepilot-rapport-import.${options.format}`,
      contentType: CONTENT_TYPES[options.format],
    };
  }

  private async sheet(
    organizationId: string,
    l: ExportLabels,
    name: string,
    headers: string[],
    query: object,
    rows: ExportCell[][],
  ): Promise<Sheet> {
    const organization = await this.prisma.organization.findUniqueOrThrow({
      where: { id: organizationId },
      select: { legalName: true, tradeName: true, baseCurrency: true, timezone: true },
    });
    const filters = Object.entries(query)
      .filter(
        ([key, value]) =>
          value !== undefined &&
          value !== null &&
          value !== '' &&
          !['format', 'locale', 'page', 'pageSize'].includes(key),
      )
      .map(([key, value]) => `${key}=${String(value)}`)
      .join(', ');
    const generatedAt = new Intl.DateTimeFormat('sv-SE', {
      timeZone: organization.timezone,
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date());
    return {
      name,
      headers,
      rows,
      info: [
        [l.info.organization, organization.tradeName ?? organization.legalName],
        [l.info.dataset, name],
        [l.info.filters, filters || l.info.none],
        [l.info.currency, organization.baseCurrency],
        [l.info.generatedAt, `${generatedAt} (${organization.timezone})`],
        [l.info.rows, String(rows.length)],
        ...(rows.length >= MAX_EXPORT_ROWS
          ? ([[l.info.limit, String(MAX_EXPORT_ROWS)]] as [string, string][])
          : []),
      ],
    };
  }

  private async finish(
    actor: AuthenticatedUser,
    membership: CurrentMembershipContext,
    dataset: string,
    sheet: Sheet,
    options: Options,
  ): Promise<ExportFile> {
    const buffer =
      options.format === 'xlsx' ? await toXlsx(sheet, options.locale === 'ar') : toCsv(sheet);
    await this.audit.record({
      organizationId: membership.organizationId,
      actorUserId: actor.userId,
      action: 'data.exported',
      entityType: 'export',
      after: { dataset, format: options.format, rows: sheet.rows.length },
    });
    const day = new Date().toISOString().slice(0, 10);
    return {
      buffer,
      fileName: `financepilot-${dataset}-${day}.${options.format}`,
      contentType: CONTENT_TYPES[options.format],
    };
  }
}
