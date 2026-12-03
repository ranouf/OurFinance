import { test, expect, login } from './fixtures.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

test('AUTO-REFRESH · les pages chargent leurs données sans bouton Actualiser', async ({ page }, testInfo) => {
  await login(page);
  const capture = async (name) => {
    if (!process.env.PR_UI_CAPTURE_DIR) return;
    await mkdir(process.env.PR_UI_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `${name}-${testInfo.project.name}.png`), fullPage: true });
  };
  for (const [route, selector, name] of [
    ['/groups', 'app-activity-history', 'groups'],
    ['/expenses', 'app-expense-history', 'expenses'],
    ['/statistics', 'app-statistics-summary', 'statistics'],
    ['/account/data?view=restore', 'app-restore-panel', 'restore'],
  ]) {
    await page.goto(route);
    if (route === '/groups' && (page.viewportSize()?.width ?? 0) < 1024)
      await page.locator('app-ui-group-card').filter({ hasText: 'Famille recette' }).first().click();
    await expect(page.locator(selector)).toBeVisible();
    await expect(page.getByRole('button', { name: /Actualiser/i })).toHaveCount(0);
    await capture(name);
  }
});
