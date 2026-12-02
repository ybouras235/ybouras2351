import { type Prisma } from '@prisma/client';

/**
 * Efface toutes les données d'une organisation, dans l'ordre des clés étrangères (toutes en
 * RESTRICT : rien ne disparaît par cascade implicite). Doit s'exécuter dans une transaction :
 * la variable `financepilot.purge_organization_id`, locale à la transaction, autorise les
 * triggers de protection à laisser supprimer les lignes de CETTE organisation uniquement
 * (migration 20261202090000).
 */
export async function purgeOrganization(
  tx: Prisma.TransactionClient,
  organizationId: string,
): Promise<Record<string, number>> {
  await tx.$executeRaw`SELECT set_config('financepilot.purge_organization_id', ${organizationId}, true)`;
  const where = { organizationId };
  const counts: Record<string, number> = {};
  const run = async (name: string, op: Promise<{ count: number }>) => {
    counts[name] = (await op).count;
  };

  await run('payments', tx.payment.deleteMany({ where }));
  await run('importRows', tx.importRow.deleteMany({ where }));
  await run('transactions', tx.transaction.deleteMany({ where }));
  await run('importBatches', tx.importBatch.deleteMany({ where }));
  await run('documents', tx.document.deleteMany({ where }));
  await run('budgetLines', tx.budgetLine.deleteMany({ where }));
  await tx.budget.updateMany({ where, data: { revisionOfId: null } });
  await run('budgets', tx.budget.deleteMany({ where }));
  await run('counterparties', tx.counterparty.deleteMany({ where }));
  await tx.category.updateMany({ where, data: { parentId: null } });
  await run('categories', tx.category.deleteMany({ where }));
  await run('financialAccounts', tx.financialAccount.deleteMany({ where }));
  await run('exchangeRates', tx.exchangeRate.deleteMany({ where }));
  await run('invitations', tx.invitation.deleteMany({ where }));
  await run('members', tx.organizationMember.deleteMany({ where }));
  await run('notifications', tx.notification.deleteMany({ where }));
  await run('auditLogs', tx.auditLog.deleteMany({ where }));
  await tx.organization.delete({ where: { id: organizationId } });
  return counts;
}
