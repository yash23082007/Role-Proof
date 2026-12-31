const { test, expect } = require('@playwright/test');
test('all 20 Evidence Desk views render, including extraction, provenance and confirmation', async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(90000);
  const folder = process.env.ROLEPROOF_SCREENSHOTS;
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  async function check(id, selector) {
    await page.locator(selector).first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    const dims = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    expect(dims[0], 'screen ' + id).toBeLessThanOrEqual(dims[1]);
    if (folder) await page.screenshot({ path: folder + '/view-' + id + '.png', fullPage: true });
  }
  await page.setViewportSize({ width: 1280, height: 1024 });
  for (const [idx, route] of ['/', '/demo', '/methodology', '/privacy'].entries()) {
    await page.goto(route);
    await check(idx + 1, 'h1');
    if (idx === 1) {
      await page.getByRole('button', { name: /Application URL/ }).click();
      await expect(page.locator('.inspector h3')).toHaveText('Public job listing');
    }
  }
  await page.goto('/checks/new');
  await page
    .getByLabel('Paste job listing text')
    .fill(
      'Northbridge Applied Labs — Junior Product Research Intern. Location: Toronto, ON. A $145 refundable hardware deposit is due before onboarding. Interns complete an unpaid six-week trial. Apply at https://northbridge-apply.example/intern.',
    );
  await page.getByRole('button', { name: /Recruiter/ }).click();
  await page
    .getByLabel('Paste recruiter message')
    .fill(
      'Contact talent.northbridge@gmail.com. Selected interns receive a $2,400 monthly stipend from week one. Work mode: Remote.',
    );
  await page.getByRole('button', { name: /Job listing/ }).click();
  await check(5, '.intake');
  let release;
  const hold = new Promise((resolve) => {
    release = resolve;
  });
  await page.route(
    '**/api/v1/checks',
    async (route) => {
      await hold;
      await route.continue();
    },
    { times: 1 },
  );
  await page.getByRole('button', { name: /Extract claims/ }).click();
  try {
    await check(6, '.processing');
  } finally {
    release();
  }
  await check(7, '.audit');
  await expect(page.locator('.audit input')).toHaveCount(11);
  const url = page.url().split('#')[0];
  {
    const other = await browser.newContext();
    try {
      const path = baseURL + '/api/v1/checks/' + url.split('/').pop();
      for (const suffix of ['', '/export.csv', '/export.json', '/evidence']) {
        const response = await other.request.get(path + suffix);
        expect(response.status()).toBe(404);
        expect(response.headers()['cache-control']).toContain('no-store');
      }
      expect((await other.request.delete(path)).status()).toBe(404);
      const list = await other.request.get(baseURL + '/api/v1/checks');
      expect(await list.json()).toEqual([]);
    } finally {
      await other.close();
    }
  }
  await page.getByRole('link', { name: 'Open evidence report' }).first().click();
  await check(8, '.view-overview');
  await page.keyboard.press('Control+k');
  await page.getByRole('button', { name: 'Evidence map' }).click();
  await check(9, '.view-map .connections path');
  for (const [i, key] of ['findings', 'sources', 'questions'].entries()) {
    await page.locator('nav a[href="#' + key + '"]').click();
    if (key === 'questions') await page.getByRole('checkbox').first().check();
    await check(10 + i, '.view-' + key);
  }
  await page.goto('/checks');
  await check(13, '.history article');
  await page.goto(url + '#export');
  await check(14, '.view-export pre:not(:empty)');
  await page.getByRole('link', { name: 'Back to overview' }).click();
  await page.getByRole('button', { name: 'Delete review' }).click();
  await check(15, 'dialog[open]');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await check(16, '.intro');
  await page.goto('/checks/new');
  await page.getByRole('button', { name: /Add sample/ }).click();
  await check(17, '.intake .file');
  await page.goto(url);
  await check(18, '.view-overview');
  await page.locator('nav a[href="#findings"]').click();
  await check(19, '.explorer');
  await page.goto('/checks');
  await check(20, '.history article');
  expect(errors).toEqual([]);
  await page.request.delete('/api/v1/checks/' + url.split('/').pop());
});
