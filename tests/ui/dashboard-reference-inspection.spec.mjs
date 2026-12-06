import { test, expect, login } from './fixtures.mjs';

test('inspection Accueil à la taille de la maquette', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Comparaison de la maquette à 1536 px uniquement');
  await page.setViewportSize({ width: 1536, height: 1024 });
  await login(page);
  await expect(page.getByRole('heading', { name: 'Bonjour !' })).toBeVisible();
  const cloud = page.locator('img[src="/illustrations/dashboard-greeting-cloud.svg"]');
  await expect(cloud).toBeVisible();
  const frieze = page.locator('img[src="/illustrations/footer-paris-houses.png"]');
  await expect(frieze).toBeVisible();
  expect(await frieze.evaluate(element => getComputedStyle(element).position)).toBe('fixed');
  expect(await frieze.evaluate(element => element.naturalWidth)).toBeGreaterThan(0);
  expect(await page.locator('.pop-sidebar').evaluate(element => getComputedStyle(element).backgroundImage)).toContain('gradient');
  const banner = page.locator('.dashboard-cloud');
  await expect(banner.locator('app-ui-alert')).toHaveCount(0);
  await expect(page.locator('.dashboard-summary-grid section:nth-child(2) app-ui-alert')).toHaveCount(0);
  await expect(banner.locator('img:visible')).toHaveAttribute('src', '/illustrations/dashboard-welcome-desktop-v5.png');
  expect(await banner.evaluate(element => getComputedStyle(element).borderTopWidth)).toBe('0px');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  const actions = page.locator('.dashboard-action-coral').locator('..');
  await expect(actions.locator('.dashboard-action')).toHaveCount(3);
  const firstAction = await actions.locator('.dashboard-action').first().boundingBox();
  const calendar = await actions.locator('img[src="/illustrations/dashboard-calendar.svg"]').boundingBox();
  const actionBounds = await actions.boundingBox();
  const summaries = await page.locator('.dashboard-summary-grid').boundingBox();
  expect(calendar.y).toBeLessThan(firstAction.y + firstAction.height);
  expect(summaries.y - (actionBounds.y + actionBounds.height)).toBeLessThan(50);
  await page.screenshot({ path: testInfo.outputPath('dashboard-1536.png'), fullPage: false });
  await page.setViewportSize({ width: 1024, height: 768 });
  await expect(banner.locator('img:visible')).toHaveAttribute('src', '/illustrations/dashboard-welcome-mobile.webp');
  await expect(cloud).toBeVisible();
  const shellHeader = await page.locator('.dashboard-shell-header').boundingBox();
  const greeting = await page.locator('.dashboard-greeting').boundingBox();
  expect(shellHeader.y + shellHeader.height).toBeLessThanOrEqual(greeting.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
  await page.screenshot({ path: testInfo.outputPath('dashboard-1024.png'), fullPage: false });
});

test('la frise reste visible sur les pages connectées', async ({ page }, testInfo) => {
  await login(page);
  for (const route of ['/dashboard', '/groups', '/expenses', '/balances', '/statistics', '/account/profile']) {
    await page.goto(route);
    await expect(page.locator('.pop-group-picker select option').first()).toContainText('Famille recette');
    await expect(page.locator('header details summary')).not.toContainText('@');
    const frieze = page.locator('img[src="/illustrations/footer-paris-houses.png"]');
    await expect(frieze).toBeVisible();
    expect(await frieze.evaluate(element => element.naturalWidth)).toBeGreaterThan(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
    expect(await page.locator('app-shell > div > div > main').evaluate(element => Number.parseFloat(getComputedStyle(element).paddingBottom))).toBeGreaterThanOrEqual(100);
    if (route === '/dashboard') {
      const banner = ['mobile', 'petit-mobile'].includes(testInfo.project.name) ? page.locator('.dashboard-mobile-hero') : page.locator('.dashboard-cloud');
      await expect(banner).toBeVisible();
      await expect(page.locator('.dashboard-cloud app-ui-alert')).toHaveCount(0);
      if (['mobile', 'petit-mobile'].includes(testInfo.project.name)) {
        const box = await banner.boundingBox();
        expect(box.width / box.height).toBeGreaterThan(2);
        await expect(page.locator('.dashboard-summary-grid [aria-label="Dépenses récentes"]')).toBeVisible();
      }
      await page.screenshot({ path: testInfo.outputPath(`dashboard-shell-${testInfo.project.name}.png`), fullPage: false });
    }
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.screenshot({ path: testInfo.outputPath(`bottom-${route.replaceAll('/', '-')}-${testInfo.project.name}.png`), fullPage: false });
  }
});
