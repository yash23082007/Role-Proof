const { test, expect } = require('@playwright/test');

test('synthetic review can be inspected, corrected, exported, and deleted', async ({ page }) => {
  await page.goto('/demo');
  await expect(page.getByText('FICTIONAL SAMPLE')).toBeVisible();
  await page.getByRole('link', { name: /Load synthetic example/ }).click();
  await page.getByRole('button', { name: /Extract claims/ }).click();
  await expect(page.getByRole('heading', { name: 'Claim verification' })).toBeVisible({
    timeout: 15000,
  });
  await page.getByRole('link', { name: 'Open evidence report' }).last().click();

  await expect(page.getByRole('heading', { name: 'A payment or deposit is mentioned' })).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Contact and application domains differ' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Recruiter authorization remains open' }),
  ).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Run timeline' })).toBeVisible();
  await page.getByRole('button', { name: /^Open question/ }).click();
  await expect(
    page.getByRole('heading', { name: 'A payment or deposit is mentioned' }),
  ).not.toBeVisible();
  await page.getByRole('button', { name: /^All/ }).click();
  await expect(page.getByRole('heading', { name: 'A payment or deposit is mentioned' })).toBeVisible();
  await expect(page.getByText(/This is a structured review, not a fraud verdict/)).toBeVisible();

  const compensation = page.getByRole('textbox', { name: 'Edit Compensation' });
  await compensation.fill('₹37,000 per month');
  await compensation.press('Tab');
  await expect(compensation).toHaveValue('₹37,000 per month');
  await expect(page.getByText(/What changed:/)).toBeVisible();

  await page.locator('[data-rule-id="R-PAYMENT-01"]').getByText('Why this fired').click();
  await expect(page.getByText(/Does not prove a fee is illegitimate/)).toBeVisible();

  await page
    .locator('[data-rule-id="R-PAYMENT-01"]')
    .getByRole('button', { name: /Trace in/ })
    .click();
  await expect(page.getByRole('dialog', { name: 'Evidence details' })).toBeVisible();
  await expect(page.locator('.evidence-highlight')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Review receipt' }).click();
  await expect(page.getByRole('dialog', { name: 'Opportunity Review File' })).toBeVisible();
  await expect(page.getByText('NOT A FRAUD VERDICT', { exact: true })).toBeVisible();
  await expect(page.getByText('m***@gmail.com')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'Export', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download JSON' }).click();
  const jsonDownload = await download;
  expect(jsonDownload.suggestedFilename()).toContain('.json');
  const fs = require('node:fs/promises');
  const raw = await fs.readFile(await jsonDownload.path(), 'utf8');
  await expect(page.locator('pre')).toHaveText(raw);
  expect(JSON.parse(raw).claims.find((c) => c.label === 'Compensation').value).toBe('₹37,000 per month');

  const id = new URL(page.url()).pathname.split('/').pop();
  const csv = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download CSV' }).click();
  const csvDownload = await csv;
  expect(csvDownload.suggestedFilename()).toContain('.csv');
  await page.getByRole('button', { name: 'CSV', exact: true }).click();
  await expect(page.locator('pre')).toHaveText(await fs.readFile(await csvDownload.path(), 'utf8'));
  await page.getByRole('link', { name: 'Back to overview' }).click();
  await page.getByRole('button', { name: 'Delete review' }).click();
  await expect(page.getByRole('button', { name: 'Delete saved report' })).toBeDisabled();
  await page.getByRole('dialog').getByRole('textbox').fill(id);
  await page.getByRole('button', { name: 'Delete saved report' }).click();
  await expect(page.getByText('Review deleted from history.')).toBeVisible();
});

test('saved reviews page lists created reviews and supports feedback and deletion', async ({ page }) => {
  await page.goto('/demo');
  await page.getByRole('link', { name: /Load synthetic example/ }).click();
  await page.getByRole('button', { name: /Extract claims/ }).click();
  await expect(page.getByRole('heading', { name: 'Claim verification' })).toBeVisible({
    timeout: 15000,
  });
  await page.getByRole('link', { name: 'Open evidence report' }).last().click();
  await expect(page.getByRole('heading', { name: 'Was this review helpful?' })).toBeVisible();

  await page.getByRole('button', { name: 'Useful' }).click();
  await page.getByRole('button', { name: 'Save feedback' }).click();
  await expect(page.getByText('Feedback saved for this review.')).toBeVisible();

  const urlParts = new URL(page.url()).pathname.split('/');
  const checkId = urlParts[urlParts.length - 1];

  await page.getByRole('link', { name: 'Review history' }).first().click();
  await expect(page.getByRole('heading', { name: 'Review history' })).toBeVisible();
  await expect(page.getByText(checkId)).toBeVisible();

  await page.getByRole('button', { name: `Delete review ${checkId}` }).click();
  await page.getByRole('dialog').getByRole('textbox').fill(checkId);
  await page.getByRole('button', { name: 'Delete saved report' }).click();
  await expect(page.getByRole('dialog')).not.toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete review ' + checkId })).toHaveCount(0);
  await expect(page.getByText('Loading saved reviews…')).not.toBeVisible();
  await expect(page.getByText(checkId)).not.toBeVisible();
});

test('repeat text reviews, file upload provenance, source-fetch failure, drawer Escape, and mobile navigation work', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/checks/new');
  await expect(page.getByRole('link', { name: 'Review history' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Methodology' })).toBeVisible();

  await page.getByLabel('Public job or company page').fill('https://example.com/careers/intern');
  await page.locator('input[type="file"]').setInputFiles([
    {
      name: 'offer-one.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Northstar Labs is hiring a Design Intern. Stipend: ₹35,000 per month.'),
    },
    {
      name: 'offer-two.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('Northstar Labs is hiring a Design Intern. Stipend: ₹50,000 per month.'),
    },
  ]);
  await page.getByRole('button', { name: /Extract claims/ }).click();
  await expect(page.getByRole('heading', { name: 'Claim verification' })).toBeVisible({
    timeout: 15000,
  });
  await page.getByRole('link', { name: 'Open evidence report' }).last().click();

  await expect(page.getByText(/Some public pages were unavailable/)).toBeVisible();
  await expect(
    page.getByRole('heading', { name: 'Compensation differs across supplied sources' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: /^SRC-00\d offer-one\.txt/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^SRC-00\d offer-two\.txt/ })).toBeVisible();

  await page.getByRole('button', { name: /^SRC-00\d offer-one\.txt/ }).click();
  await expect(page.getByRole('dialog', { name: 'Evidence details' })).toBeVisible();
  const closeEvidence = page.getByRole('button', { name: 'Close evidence' });
  await expect(closeEvidence).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(closeEvidence).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(closeEvidence).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Evidence details' })).not.toBeVisible();

  await page.getByRole('link', { name: 'Review another opportunity' }).click();
  await page.getByLabel(/Paste job listing text/).fill('Northstar Labs is hiring a Product Analyst.');
  await page.getByRole('button', { name: /Extract claims/ }).click();
  await expect(page.getByRole('heading', { name: 'Claim verification' })).toBeVisible({
    timeout: 15000,
  });
  await page.getByRole('link', { name: 'Open evidence report' }).last().click();
  await expect(page.getByRole('heading', { name: 'Product Analyst' })).toBeVisible();
});

test('pasted text retains distinct sources, updates claims and builds a follow-up draft', async ({
  page,
}) => {
  await page.goto('/checks/new');
  await page
    .getByLabel('Paste job listing text')
    .fill(
      'Acme Labs is hiring a Research Intern. Stipend: $2000 per month. No application fee is required.',
    );
  await page.getByRole('button', { name: 'Recruiter message' }).click();
  await page
    .getByLabel('Paste recruiter message')
    .fill('Stipend: $1500 per month. A refundable deposit of $300 is required.');
  await page.getByRole('button', { name: /Extract claims/ }).click();
  await expect(page.getByRole('heading', { name: 'Claim verification' })).toBeVisible({
    timeout: 15000,
  });
  const field = page.getByLabel('Edit Company');
  await field.fill('Acme Research');
  await field.press('Enter');
  await expect(page.getByText(/What changed/)).toBeVisible();
  await page.reload();
  await expect(field).toHaveValue('Acme Research');
  await page.getByRole('link', { name: 'Open evidence report' }).first().click();
  await page.locator('nav a[href="#map"]').click();
  await expect(page.getByText('Compensation differs across supplied sources')).toBeVisible();
  await page.getByRole('button', { name: /Compensation differs/ }).click();
  await expect(page.getByText('Showing one connection')).toBeVisible();
  await page.getByRole('button', { name: 'Accessible list' }).click();
  await page.getByRole('link', { name: /^Unresolved questions/ }).click();
  await page.getByRole('checkbox', { name: /Payment/ }).check();
  await expect(page.locator('pre')).toContainText('Is a payment required');
  await page.getByRole('link', { name: /Source records/ }).click();
  await expect(page.locator('.source-row').getByRole('button', { name: /Recruiter message/ })).toBeVisible();
  await expect(page.locator('.source-row')).toHaveCount(2);
});

test('a corrected review persists after reload and can be found again from history', async ({ page }) => {
  await page.goto('/checks/new');
  await page.getByLabel('Paste job listing text').fill(
    'Company: Cedar Grove Labs\nRole: Software Engineer\nLocation: New York, NY\nWork mode: Hybrid\nSalary: $120,000 per year\nApply by March 15, 2027 at https://careers.cedar.example/jobs/42.',
  );
  await page.getByRole('button', { name: 'Recruiter message' }).click();
  await page.getByLabel('Paste recruiter message').fill('Salary: $95,000 per year. Work mode: Remote.');
  await page.getByRole('button', { name: /Extract claims/ }).click();
  const location = page.getByLabel('Edit Location');
  await expect(location).toHaveValue('New York, NY', { timeout: 15000 });
  const deadline = page.getByLabel('Edit Application deadline');
  await expect(deadline).toHaveValue('March 15, 2027');
  await deadline.clear();
  await deadline.press('Tab');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await page.reload();
  await expect(deadline).toHaveValue('');
  await page.getByRole('button', { name: 'Restore original' }).click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();
  await expect(deadline).toHaveValue('March 15, 2027');
  await page.getByRole('link', { name: 'Open evidence report' }).first().click();
  await page.getByRole('link', { name: 'Evidence map' }).click();
  await page.getByRole('button', { name: /Compensation differs/ }).click();
  await expect(page.getByRole('button', { name: /120,000.*95,000/ })).toBeVisible();
  await page.getByRole('link', { name: 'Review history' }).first().click();
  const search = page.getByRole('searchbox');
  await search.fill('no matching listing');
  await expect(page.getByText('No matching reviews')).toBeVisible();
  await search.fill('Cedar Grove');
  await expect(page.getByRole('heading', { name: /Software Engineer.*Cedar Grove/ })).toBeVisible();
  await page.getByRole('link', { name: 'Open report' }).click();
  await expect(page.getByLabel('Edit Location')).toHaveValue('New York, NY');
});

test('intake recovers from unavailable service without losing the draft', async ({ page }) => {
  await page.route('**/api/health', (route) => route.fulfill({ status: 503, body: 'maintenance' }));
  await page.goto('/checks/new');
  await expect(page.getByText(/temporarily unavailable/)).toBeVisible();
  const text = page.getByLabel('Paste job listing text');
  await text.fill('Cedar Grove Labs is hiring an Engineer.');
  const submit = page.getByRole('button', { name: /Extract claims/ });
  await expect(submit).toBeDisabled();
  await page.unroute('**/api/health');
  await page.getByRole('button', { name: 'Retry connection' }).click();
  await expect(submit).toBeEnabled();
  await expect(text).toHaveValue('Cedar Grove Labs is hiring an Engineer.');
  await page.getByText('More source links').click();
  await page.getByLabel('Other official source links').fill('not a url');
  await submit.click();
  await expect(page.getByRole('alert')).toContainText('HTTP or HTTPS');
  await expect(text).toHaveValue('Cedar Grove Labs is hiring an Engineer.');
});

test('public pages and report tabs fit narrow and desktop screens', async ({ page }) => {
  test.setTimeout(90000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const width of [320, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    for (const path of [
      '/',
      '/methodology',
      '/privacy',
      '/checks/new',
      '/checks',
      '/demo',
      '/demo#map',
      '/demo#questions',
      '/demo#findings',
      '/demo#sources',
    ]) {
      await page.goto(path);
      if (path === '/checks') await expect(page.getByRole('searchbox')).toBeVisible();
      else await expect(page.locator('h1').first()).toBeVisible();
      if (path.includes('#'))
        await expect(page.locator('.report nav a[aria-current]')).toHaveAttribute(
          'href',
          '#' + path.split('#')[1],
        );
      await page.evaluate(() => document.fonts.ready);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
        path + ' at ' + width,
      ).toBeLessThanOrEqual(width);
      if (process.env.ROLEPROOF_SCREENSHOTS && [390, 1280].includes(width))
        await page.screenshot({
          path: process.env.ROLEPROOF_SCREENSHOTS + '/' + width + path.replaceAll('/', '-') + '.png',
          fullPage: true,
        });
    }
  }
  expect(errors).toEqual([]);
});
