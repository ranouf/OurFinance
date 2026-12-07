import { expect, test } from '@playwright/test';
import { join } from 'node:path';

test('La galerie montre chaque variante du bouton sur mobile et desktop', async ({ page }, testInfo) => {
  await page.goto('/ui/components');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const variants = ['primary', 'coral', 'secondary', 'outline', 'ghost', 'danger'];
  for (const variant of variants) {
    const sample = page.locator('#buttons').getByText(variant, { exact: true });
    await expect(sample).toHaveCount(1);
  }
  const primary = page.locator('#buttons app-ui-button').first().locator('button');
  await expect(primary).toBeVisible();
  if (process.env.PR_UI_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `components-gallery-${testInfo.project.name}.png`), fullPage: true });
  }
});
