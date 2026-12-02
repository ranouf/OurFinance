import { test, expect, login } from './fixtures.mjs';

test('S1 · la période confirmée survit à la navigation et le groupe reste celui du shell', async ({ page }) => {
  await login(page);
  await page.goto('/statistics');
  const statistics = page.locator('app-statistics-summary');
  await expect(statistics.locator('app-dropdown')).toHaveCount(0);
  const period = statistics.locator('app-ui-period-range');
  const trigger = period.getByRole('button', { name: /^Période :/ });
  const initial = await trigger.getAttribute('aria-label');
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Choisir une période' });
  await dialog.getByRole('button', { name: 'Mois précédents' }).click();
  await dialog.locator('button[aria-pressed]').filter({ hasText: /janvier|January/ }).first().click();
  await dialog.getByRole('button', { name: 'Appliquer' }).click();
  const chosen = await trigger.getAttribute('aria-label');
  expect(chosen).not.toBe(initial);
  await page.goto('/groups');
  await page.goto('/statistics');
  await expect(statistics.getByRole('button', { name: chosen })).toBeVisible();
});
