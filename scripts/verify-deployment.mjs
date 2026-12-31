import assert from 'node:assert/strict';

const origin = new URL(process.argv[2] || process.env.ROLEPROOF_ORIGIN);
assert.equal(origin.href, origin.origin + '/', 'Pass the web origin without a path or credentials.');
const local = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
if (!local) assert.equal(origin.protocol, 'https:', 'The deployed site must use HTTPS.');

async function check(path, options = {}) {
  const response = await fetch(new URL(path, origin), {
    redirect: 'error', signal: AbortSignal.timeout(30000), ...options,
  });
  assert.ok(response.ok, path + ' returned HTTP ' + response.status);
  return response;
}

const page = await check('/checks/new');
assert.match(await page.text(), /Extract claims/);
assert.match(page.headers.get('x-robots-tag') ?? '', /noindex/i);
const response = await check('/api/health');
assert.match(response.headers.get('cache-control') ?? '', /no-store/i);
const health = await response.json();
assert.equal(health.status, 'ok');
assert.equal(health.mode, 'browser', 'The API must isolate review history by browser.');
if (!local) assert.equal(health.secure_cookie, true, 'Enable secure cookies on the API.');

const cors = await check('/api/v1/checks', {
  method: 'OPTIONS',
  headers: { Origin: origin.origin, 'Access-Control-Request-Method': 'POST' },
});
assert.equal(cors.headers.get('access-control-allow-origin'), origin.origin,
  'Add the exact web origin to ROLEPROOF_CORS_ORIGINS on the API.');
console.log('Verified the review page, API proxy, browser isolation settings and web origin on', origin.origin);
