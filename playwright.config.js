const path = require('node:path');
const os = require('node:os');
const { defineConfig, devices } = require('@playwright/test');

const release = process.env.ROLEPROOF_TEST_RELEASE === 'true';
const production = process.env.ROLEPROOF_TEST_PRODUCTION === 'true';
const e2eDbPath = path.join(os.tmpdir(), `roleproof-e2e-${process.pid}.sqlite3`);

module.exports = defineConfig({
  testDir: './apps/web/tests',
  testMatch: '**/*.spec.js',
  fullyParallel: false,
  workers: release ? 2 : 1,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: release ? 'http://127.0.0.1:3210' : 'http://127.0.0.1:3100',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE
      ? { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } }
      : {}),
  },
  webServer: release
    ? undefined
    : [
        {
          command: 'python -m uvicorn services.api.app.main:app --host 127.0.0.1 --port 8100',
          url: 'http://127.0.0.1:8100/api/health',
          env: {
            ROLEPROOF_CORS_ORIGINS: 'http://127.0.0.1:3100',
            ROLEPROOF_DB: e2eDbPath,
            ROLEPROOF_ISOLATE_REVIEWS: 'true',
            ROLEPROOF_SECURE_COOKIE: 'false',
            URL_FETCH_ENABLED: 'false',
          },
          reuseExistingServer: false,
          timeout: 60_000,
        },
        {
          command: production
            ? 'node node_modules/next/dist/bin/next start apps/web --hostname 127.0.0.1 --port 3100'
            : 'npm run dev --workspace @roleproof/web -- --port 3100',
          url: 'http://127.0.0.1:3100',
          env: { ROLEPROOF_API_URL: 'http://127.0.0.1:8100', NEXT_PUBLIC_BROWSER_HISTORY: 'true' },
          reuseExistingServer: false,
          timeout: 60_000,
        },
      ],
});
