import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadRootEnvFile } from './load-env-file';

describe('loadRootEnvFile', () => {
  afterEach(() => {
    delete process.env.FP_TEST_VALUE;
  });

  it('remonte jusqu’au .env de la racine sans écraser les variables existantes', () => {
    const root = mkdtempSync(join(tmpdir(), 'fp-env-'));
    const nested = join(root, 'apps', 'api');
    mkdirSync(nested, { recursive: true });
    writeFileSync(join(root, '.env'), 'FP_TEST_VALUE=depuis-fichier\n');

    expect(loadRootEnvFile(nested)).toBe(join(root, '.env'));
    expect(process.env.FP_TEST_VALUE).toBe('depuis-fichier');

    process.env.FP_TEST_VALUE = 'deja-defini';
    loadRootEnvFile(nested);
    expect(process.env.FP_TEST_VALUE).toBe('deja-defini');
  });

  it('s’arrête à la racine du monorepo si aucun .env n’existe', () => {
    const root = mkdtempSync(join(tmpdir(), 'fp-env-'));
    writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages: []\n');
    const nested = join(root, 'apps');
    mkdirSync(nested);
    expect(loadRootEnvFile(nested)).toBeNull();
  });
});
