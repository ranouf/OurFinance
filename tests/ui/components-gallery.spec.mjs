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
  await expect(page.locator('#buttons app-ui-button button:disabled')).toHaveCount(2);
  await expect(page.locator('#buttons app-ui-button button[aria-busy="true"]')).toHaveCount(1);
  await expect(page.locator('#alerts app-ui-alert')).toHaveCount(4);
  await expect(page.locator('#alerts app-ui-alert[variant="success"]')).toHaveCount(1);
  await expect(page.locator('app-ui-success-state')).toHaveCount(0);
  await expect(page.locator('img[src="/illustrations/cafe-terrace-desktop.svg"]')).toHaveCount(0);
  await expect(page.locator('#alerts app-ui-toast')).toHaveCount(0);
  await expect(page.locator('#badges app-ui-chip')).toHaveCount(1);
  const slider = page.locator('#split-slider input[type="range"]');
  await expect(slider).toHaveValue('60');
  await slider.focus();
  await slider.press('ArrowRight');
  await expect(slider).toHaveValue('61');
  await expect(page.locator('#split-slider')).toContainText('61 % / 39 %');
  await slider.press('ArrowLeft');
  await expect(page.locator('app-ui-progress-bar [role="progressbar"]').first()).toBeVisible();
  const password = page.locator('#demo-password');
  const visibility = page.locator('app-password-input button');
  await expect(password).toHaveAttribute('type', 'password');
  await visibility.click();
  await expect(password).toHaveAttribute('type', 'text');
  await visibility.click();
  await expect(password).toHaveAttribute('type', 'password');
  const autocomplete = page.locator('#autocomplete-demo');
  await autocomplete.getByRole('combobox', { name: 'Rechercher' }).fill('Test');
  const sections = autocomplete.locator('details');
  await expect(sections).toHaveCount(3);
  for (const section of await sections.all()) {
    await expect(section.locator('summary')).toContainText('(4)');
    await expect(section.getByRole('listitem')).toHaveCount(3);
    await expect(section.getByRole('button', { name: /Voir plus/ })).toBeVisible();
  }
  await sections.nth(1).locator('summary').click();
  await expect(sections.nth(1)).not.toHaveAttribute('open', '');
  if (process.env.PR_UI_CAPTURE_DIR) {
    await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `components-gallery-${testInfo.project.name}.png`), fullPage: true });
  }
});
