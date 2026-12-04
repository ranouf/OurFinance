import { test, expect, login } from './fixtures.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

test('D1 · la scène Dépenses conserve la liste et la vue de saisie', async ({ page }, testInfo) => {
  await login(page);
  await page.goto('/expenses');
  const art = page.locator('header picture img');
  await expect(art).toBeVisible();
  await expect.poll(() => art.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
  const expected = testInfo.project.name === 'desktop' ? 'expenses-checkout-desktop.webp' : 'expenses-checkout-mobile.webp';
  expect(await art.evaluate(image => new URL(image.currentSrc).pathname)).toContain(expected);
  await expect(page.locator('app-expense-history').getByText('Repas de recette')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  if (testInfo.project.name === 'mobile') {
    const firstExpense = await page.locator('#expense-repas').boundingBox();
    const addButton = await page.getByRole('button', { name: 'Ajouter une dépense' }).boundingBox();
    expect(firstExpense.y + firstExpense.height).toBeLessThanOrEqual(addButton.y);
  }
  if (process.env.EXPENSE_BANNER_CAPTURE_DIR) {
    await mkdir(process.env.EXPENSE_BANNER_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.EXPENSE_BANNER_CAPTURE_DIR, `expenses-${testInfo.project.name}.png`) });
  }
  if (testInfo.project.name !== 'desktop') {
    await page.getByRole('button', { name: 'Ajouter une dépense' }).click();
    await expect(page.locator('app-expense-form')).toBeVisible();
    await expect(art).toHaveCount(0);
  }
});
