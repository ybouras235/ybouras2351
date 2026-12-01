import { type Locale } from '@financepilot/contracts';
import { type Prisma } from '@prisma/client';
import { SYSTEM_CATEGORIES } from './system-categories';

/**
 * Crée les catégories proposées par défaut pour une organisation, dans sa langue.
 * Idempotent : une catégorie déjà présente (même clé, ou même nom) n'est pas recréée.
 */
export async function seedSystemCategories(
  tx: Prisma.TransactionClient,
  organizationId: string,
  locale: Locale,
): Promise<void> {
  await tx.category.createMany({
    data: SYSTEM_CATEGORIES.map((category) => ({
      organizationId,
      kind: category.kind,
      name: category.names[locale],
      pnlClass: category.pnlClass,
      color: category.color,
      systemKey: category.key,
    })),
    skipDuplicates: true,
  });
}
