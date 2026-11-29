import { defineConfig, devices } from '@playwright/test';

// Tests de bout en bout (make e2e) : l'interface et l'API du service e2e de docker-compose.yml, sur une base jetable,
// à l'heure de FAKE_NOW. Chaque test crée ses données : ils tournent en parallèle.
export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? [['list'], ['github']] : 'list',
  // Le serveur de développement de Next.js compile chaque page à sa première visite.
  timeout: 60_000,
  expect: { timeout: 15_000 },
  outputDir: 'test-results',
  use: {
    baseURL: process.env['WEB_URL'] ?? 'http://localhost:3030',
    locale: 'fr-FR',
    timezoneId: 'Europe/Paris',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
});
