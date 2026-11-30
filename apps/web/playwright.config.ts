import { defineConfig, devices } from '@playwright/test';
import { E2E } from './e2e/support/environment';

const isCI = Boolean(process.env.CI);

/**
 * Tests de parcours critiques, sur une pile dédiée et isolée du développement :
 * API sur le port 3101 (base financepilot_e2e, Redis n°14) et frontend sur le port 3100.
 * PostgreSQL et Redis doivent être disponibles ; l'API et le web doivent avoir été compilés.
 */
export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/support/global-setup.ts',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: E2E.webUrl,
    trace: 'off',
    locale: 'fr-FR',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], locale: 'fr-FR' } },
    { name: 'mobile', use: { ...devices['Pixel 7'], locale: 'fr-FR' } },
  ],
  webServer: [
    {
      command: 'pnpm --filter @financepilot/api start',
      url: `${E2E.apiUrl}/api/v1/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: E2E.apiEnv,
    },
    {
      command: `pnpm exec next start --port ${E2E.webPort}`,
      url: `${E2E.webUrl}/fr/status`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { API_INTERNAL_URL: E2E.apiUrl },
    },
  ],
});
