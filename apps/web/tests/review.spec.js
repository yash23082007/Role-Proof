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
