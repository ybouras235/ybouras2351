import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * Charge le fichier `.env` situé à la racine du monorepo (s'il existe) dans `process.env`.
 * Les variables déjà définies dans l'environnement ne sont jamais écrasées,
 * ce qui permet aux plateformes de déploiement d'injecter leurs propres valeurs.
 */
export function loadRootEnvFile(startDir: string = process.cwd()): string | null {
  let dir = startDir;
  for (;;) {
    const candidate = join(dir, '.env');
    if (existsSync(candidate)) {
      process.loadEnvFile(candidate);
      return candidate;
    }
    if (existsSync(join(dir, 'pnpm-workspace.yaml'))) return null; // racine atteinte
    const parent = dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}
