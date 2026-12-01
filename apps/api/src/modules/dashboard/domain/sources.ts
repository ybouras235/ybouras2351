import { type Prisma } from '@prisma/client';
import { toBusinessDate } from '../../../common/dates/business-date';
import { RateBook } from './rate-book';

type Client =
  | Prisma.TransactionClient
  | {
      $queryRaw: Prisma.TransactionClient['$queryRaw'];
      exchangeRate: Prisma.TransactionClient['exchangeRate'];
    };

/** Ligne de résultat agrégée par jour, devise, catégorie et tiers (montants HT, base engagement). */
export interface EngagementRow {
  flow: 'INCOME' | 'EXPENSE';
  date: Date;
  currency: string;
  pnlClass: string | null;
  categoryId: string | null;
  counterpartyId: string | null;
  amount: string;
}

/**
 * Base engagement (arbitrages A1, A2, A3) : factures émises et fournisseurs en HT à leur date
 * d'émission, plus les transactions validées de revenu ou de dépense qui ne règlent aucune
 * facture (une transaction de paiement n'est jamais recomptée). Partagée par le tableau de bord
 * et la comparaison budget / réel : les deux affichent donc le même « réel ».
 */
export function engagementRows(
  client: Client,
  organizationId: string,
  from: string,
  to: string,
): Promise<EngagementRow[]> {
  return client.$queryRaw<EngagementRow[]>`
    SELECT CASE WHEN d.kind = 'INVOICE' THEN 'INCOME' ELSE 'EXPENSE' END AS flow,
      d.issue_date AS date, d.currency, c.pnl_class::text AS "pnlClass",
      d.category_id AS "categoryId", d.counterparty_id AS "counterpartyId",
      SUM(d.subtotal)::text AS amount
    FROM documents d
    LEFT JOIN categories c ON c.organization_id = d.organization_id AND c.id = d.category_id
    WHERE d.organization_id = ${organizationId}::uuid AND d.lifecycle = 'ISSUED'
      AND d.issue_date BETWEEN ${from}::date AND ${to}::date
    GROUP BY 1, 2, 3, 4, 5, 6
    UNION ALL
    SELECT t.type::text AS flow, t.date, t.currency, c.pnl_class::text,
      t.category_id, t.counterparty_id, SUM(t.amount)::text
    FROM transactions t
    LEFT JOIN categories c ON c.organization_id = t.organization_id AND c.id = t.category_id
    WHERE t.organization_id = ${organizationId}::uuid AND t.status = 'VALIDATED'
      AND t.type IN ('INCOME', 'EXPENSE')
      AND t.date BETWEEN ${from}::date AND ${to}::date
      AND NOT EXISTS (
        SELECT 1 FROM payments p
        WHERE p.organization_id = t.organization_id AND p.transaction_id = t.id
      )
    GROUP BY 1, 2, 3, 4, 5, 6`;
}

/** Historique complet des taux de l'organisation vers sa devise de base. */
export async function loadRateBook(
  client: Client,
  organizationId: string,
  baseCurrency: string,
): Promise<RateBook> {
  const rates = await client.exchangeRate.findMany({
    where: { organizationId, baseCurrency },
    select: { currency: true, rateDate: true, rate: true },
  });
  return new RateBook(
    baseCurrency,
    rates.map((r) => ({
      currency: r.currency,
      rateDate: toBusinessDate(r.rateDate),
      rate: r.rate.toFixed(8),
    })),
  );
}
