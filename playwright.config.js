const path = require('node:path');
const os = require('node:os');
const { defineConfig, devices } = require('@playwright/test');

const e2eDbPath = path.join(os.tmpdir(), `roleproof-e2e-${process.pid}.sqlite3`);

module.exports = defineConfig({
  testDir: './apps/web/tests',
  testMatch: '**/*.spec.js',
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:3100',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
    ...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } } : {}),
  },
  webServer: [
    {
      command: 'python -m uvicorn services.api.app.main:app --host 127.0.0.1 --port 8100',
      url: 'http://127.0.0.1:8100/api/health',
      env: { ROLEPROOF_CORS_ORIGINS: 'http://127.0.0.1:3100', ROLEPROOF_DB: e2eDbPath },
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'npm run dev --workspace @roleproof/web -- --port 3100',
      url: 'http://127.0.0.1:3100',
      env: { ROLEPROOF_API_URL: 'http://127.0.0.1:8100' },
      reuseExistingServer: false,
      timeout: 60_000,
    },
  ],
});
