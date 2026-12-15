const { test, expect } = require('@playwright/test');

test('synthetic review can be inspected, corrected, exported, and deleted', async ({ page }) => {
  await page.goto('/demo');
  await expect(page.getByText('FICTIONAL SAMPLE')).toBeVisible();
  await page.getByRole('button', { name: /Load synthetic example/ }).click();
  await page.getByRole('button', { name: /Create evidence review/ }).click();

  await expect(page.getByRole('heading', { name: 'A payment or deposit is mentioned' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Contact and application domains differ' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Recruiter authorization remains open' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Run timeline' })).toBeVisible();
  await page.getByRole('button', { name: /^Open question/ }).click();
  await expect(page.getByRole('heading', { name: 'A payment or deposit is mentioned' })).not.toBeVisible();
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

  await page.locator('[data-rule-id="R-PAYMENT-01"]').getByRole('button', { name: /Trace in/ }).click();
  await expect(page.getByRole('dialog', { name: 'Evidence details' })).toBeVisible();
  await expect(page.locator('.evidence-highlight')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Review receipt' }).click();
  await expect(page.getByRole('dialog', { name: 'Opportunity Review File' })).toBeVisible();
  await expect(page.getByText('NOT A FRAUD VERDICT', { exact: true })).toBeVisible();
  await expect(page.getByText('m***@gmail.com')).toBeVisible();
  await page.keyboard.press('Escape');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export JSON ↓' }).click();
  expect((await download).suggestedFilename()).toContain('.json');

  await page.getByRole('button', { name: 'Delete review' }).click();
  await expect(page.getByText('Review deleted from local history.')).toBeVisible();
});

test('saved reviews page lists created reviews and supports feedback and deletion', async ({ page }) => {
  await page.goto('/demo');
  await page.getByRole('button', { name: /Load synthetic example/ }).click();
  await page.getByRole('button', { name: /Create evidence review/ }).click();
  await expect(page.getByRole('heading', { name: 'Was this review helpful?' })).toBeVisible();

  await page.getByRole('button', { name: 'Useful' }).click();
  await page.getByRole('button', { name: 'Save feedback' }).click();
  await expect(page.getByText('Feedback saved locally for this review.')).toBeVisible();

  const urlParts = page.url().split('/');
  const checkId = urlParts[urlParts.length - 1];

  await page.getByRole('link', { name: 'Saved reviews' }).click();
  await expect(page.getByRole('heading', { name: 'Saved reviews' })).toBeVisible();
  await expect(page.getByText(checkId)).toBeVisible();

  await page.getByRole('button', { name: `Delete review ${checkId}` }).click();
  await expect(page.getByText(checkId)).not.toBeVisible();
});

test('repeat text reviews, file upload provenance, source-fetch failure, drawer Escape, and mobile navigation work', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/checks/new');
  await expect(page.getByRole('link', { name: 'Saved reviews' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Methodology' })).toBeVisible();

  await page.getByLabel('Public job or company page').fill('https://example.com/careers/intern');
  await page.locator('input[type="file"]').setInputFiles([
    { name: 'offer-one.txt', mimeType: 'text/plain', buffer: Buffer.from('Northstar Labs is hiring a Design Intern. Stipend: ₹35,000 per month.') },
    { name: 'offer-two.txt', mimeType: 'text/plain', buffer: Buffer.from('Northstar Labs is hiring a Design Intern. Stipend: ₹50,000 per month.') },
  ]);
  await page.getByRole('button', { name: /Create evidence review/ }).click();

  await expect(page.getByRole('heading', { name: 'Compensation differs across supplied sources' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^offer-one\.txt/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^offer-two\.txt/ })).toBeVisible();

  await page.getByRole('button', { name: /^offer-one\.txt/ }).click();
  await expect(page.getByRole('dialog', { name: 'Evidence details' })).toBeVisible();
  const closeEvidence = page.getByRole('button', { name: 'Close evidence' });
  await expect(closeEvidence).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(closeEvidence).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(closeEvidence).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Evidence details' })).not.toBeVisible();

  await page.getByRole('link', { name: 'New check' }).click();
  await page.getByLabel(/Listing, recruiter message, or offer details/).fill('Northstar Labs is hiring a Product Analyst.');
  await page.getByRole('button', { name: /Create evidence review/ }).click();
  await expect(page.getByRole('heading', { name: 'Here’s what the material says.' })).toBeVisible();
});
