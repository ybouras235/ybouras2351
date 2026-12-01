import { type Prisma } from '@prisma/client';

/**
 * Recalcule le montant payé des documents : somme des paiements dont la transaction est
 * VALIDÉE. À appeler dans la même transaction que tout changement d'un paiement ou du statut
 * d'une transaction de paiement (création, validation, annulation, suppression).
 */
export async function recomputePaidAmounts(
  tx: Prisma.TransactionClient,
  documentIds: readonly string[],
): Promise<void> {
  if (documentIds.length === 0) return;
  await tx.$executeRaw`
    UPDATE documents d
    SET paid_amount = COALESCE((
      SELECT SUM(p.amount)
      FROM payments p
      JOIN transactions t ON t.organization_id = p.organization_id AND t.id = p.transaction_id
      WHERE p.organization_id = d.organization_id AND p.document_id = d.id AND t.status = 'VALIDATED'
    ), 0)
    WHERE d.id = ANY(${[...documentIds]}::uuid[])`;
}

/** Documents réglés (en tout ou partie) par ces transactions. */
export async function documentsPaidBy(
  tx: Prisma.TransactionClient,
  transactionIds: readonly string[],
): Promise<string[]> {
  if (transactionIds.length === 0) return [];
  const payments = await tx.payment.findMany({
    where: { transactionId: { in: [...transactionIds] } },
    select: { documentId: true },
  });
  return [...new Set(payments.map((p) => p.documentId))];
}
