import { test, expect, login } from './fixtures.mjs';

const pages = ['dashboard', 'groups', 'expenses', 'balances', 'statistics', 'account', 'account/profile', 'account/preferences', 'account/security', 'account/data'];

test('BAN · les bandeaux mobiles ont la même hauteur, l’arrondi des cartes et un objet qui dépasse', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  test.skip(!['mobile', 'petit-mobile'].includes(testInfo.project.name), 'Composition mobile uniquement');
  await login(page);
  await page.goto('/account');
  const cardRadius = await page.locator('main app-ui-section-navigation nav').first().evaluate(card => getComputedStyle(card).borderTopLeftRadius);
  expect(cardRadius).toBe('24px');
  const heights = [];
  for (const route of pages) {
    await page.goto(`/${route}`);
    const banner = page.locator('main app-ui-banner:visible');
    await expect(banner, route).toHaveCount(1);
    const art = banner.locator('.banner-art');
    const overhang = banner.locator('.banner-overhang');
    await expect(overhang, route).toBeVisible();
    await expect.poll(() => art.locator('img').evaluate(image => image.complete && image.naturalWidth), route).toBe(1920);
    expect(await art.evaluate(element => getComputedStyle(element).borderTopLeftRadius), route).toBe(cardRadius);
    // Le débordement doit contenir des pixels peints au-dessus ou au-dessous du bandeau.
    const painted = await overhang.evaluate(async element => {
      const image = new Image();
      image.src = getComputedStyle(element).backgroundImage.slice(5, -2);
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      const context = canvas.getContext('2d');
      context.drawImage(image, 0, 0);
      const count = y => context.getImageData(0, y, canvas.width, 90).data.filter((value, index) => index % 4 === 3 && value > 200).length;
      return { width: canvas.width, height: canvas.height, outside: count(0) + count(canvas.height - 90) };
    });
    expect([painted.width, painted.height], route).toEqual([1920, 860]);
    expect(painted.outside, `${route} : rien ne dépasse`).toBeGreaterThan(1000);
    const body = await art.boundingBox();
    const layer = await overhang.boundingBox();
    const title = await banner.locator('h1').boundingBox();
    expect(body.width / body.height, route).toBeCloseTo(3, 1);
    expect(Math.abs((body.y - layer.y) / body.height - 110 / 640), route).toBeLessThan(0.02);
    expect(title.y, route).toBeGreaterThanOrEqual(body.y);
    expect(title.y + title.height, route).toBeLessThanOrEqual(body.y + body.height);
    const header = await page.locator('header').first().boundingBox();
    expect(layer.y, `${route} : l’objet recouvre l’en-tête`).toBeGreaterThanOrEqual(header.y + header.height - 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), route).toBe(true);
    heights.push(body.height);
  }
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
});
