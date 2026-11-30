import { defineConfig, devices } from '@playwright/test';

const isCI = Boolean(process.env.CI);

/**
 * Tests de parcours critiques. Démarre l'API (build de production) et le frontend
 * (next start) s'ils ne tournent pas déjà ; PostgreSQL et Redis doivent être disponibles.
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:3000',
    trace: 'off',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: [
    {
      command: 'pnpm --filter @financepilot/api start',
      url: 'http://localhost:3001/api/v1/health',
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
    {
      command: 'pnpm start',
      url: 'http://localhost:3000/fr/status',
      reuseExistingServer: !isCI,
      timeout: 60_000,
    },
  ],
});
