import { spawnSync } from 'node:child_process';

const env = {
  ...process.env,
  ROLEPROOF_TEST_RELEASE: 'false',
  ROLEPROOF_TEST_PRODUCTION: 'true',
  ROLEPROOF_API_URL: 'http://127.0.0.1:8100',
  NEXT_PUBLIC_BROWSER_HISTORY: 'true',
};

for (const task of ['build', 'test:e2e']) {
  const result = spawnSync(process.execPath, [process.env.npm_execpath, 'run', task], {
    env, stdio: 'inherit',
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
