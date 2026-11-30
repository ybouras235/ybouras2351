/**
 * Données de DÉMONSTRATION — jamais de données financières réelles.
 * Toute entité créée ici doit être identifiable par le préfixe « [DEMO] ».
 * Le seed refuse de s'exécuter en production.
 */
import { PrismaClient } from '@prisma/client';

export const DEMO_PREFIX = '[DEMO]';

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Le seed de démonstration est interdit en production.');
  }
  const prisma = new PrismaClient();
  try {
    await prisma.systemSetting.upsert({
      where: { key: 'demo.seededAt' },
      create: {
        key: 'demo.seededAt',
        value: { label: `${DEMO_PREFIX} seed`, at: new Date().toISOString() },
      },
      update: { value: { label: `${DEMO_PREFIX} seed`, at: new Date().toISOString() } },
    });
    // Les données de démonstration métier (organisation, comptes, transactions) arrivent au Sprint 1+.
    process.stdout.write(`${DEMO_PREFIX} seed terminé\n`);
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  process.stderr.write(`${String(error)}\n`);
  process.exitCode = 1;
});
