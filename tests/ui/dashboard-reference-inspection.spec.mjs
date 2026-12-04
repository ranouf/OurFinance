import { test, expect, login } from './fixtures.mjs';

test('inspection Accueil à la taille de la maquette', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Comparaison de la maquette à 1536 px uniquement');
  await page.setViewportSize({ width: 1536, height: 1024 });
  await login(page);
  await expect(page.getByRole('heading', { name: 'Bonjour !' })).toBeVisible();
  await expect(page.getByText('On te doit', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Repas de recette', { exact: true })).toBeVisible();
  const banner = page.locator('.dashboard-cloud');
  await expect(banner.locator('img:visible')).toHaveAttribute('src', '/illustrations/dashboard-welcome-desktop-v5.png');
  expect(await banner.evaluate(element => getComputedStyle(element).borderTopWidth)).toBe('0px');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: testInfo.outputPath('dashboard-1536.png'), fullPage: false });
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(banner.locator('img:visible')).toHaveAttribute('src', '/illustrations/dashboard-welcome-mobile.webp');
  const shellHeader = await page.locator('.dashboard-shell-header').boundingBox();
  const greeting = await page.locator('.dashboard-greeting').boundingBox();
  expect(shellHeader.y + shellHeader.height).toBeLessThanOrEqual(greeting.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: testInfo.outputPath('dashboard-1024.png'), fullPage: false });
});
