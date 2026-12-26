import { test, expect, login } from './fixtures.mjs';

const pages = ['dashboard', 'groups', 'expenses', 'balances', 'statistics', 'account', 'account/profile', 'account/preferences', 'account/security', 'account/data'];

test('BAN · les bandeaux mobiles ont la même hauteur, l’arrondi et l’écart des cartes, et un objet qui dépasse', async ({ page }, testInfo) => {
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
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      const rows = [];
      for (let y = 0; y < canvas.height; y++) {
        let pixels = 0;
        for (let x = 0; x < canvas.width; x++) if (data[(y * canvas.width + x) * 4 + 3] > 60) pixels++;
        if (pixels > 2) rows.push(y);
      }
      return { width: canvas.width, height: canvas.height, above: Math.max(0, 110 - rows[0]), below: Math.max(0, rows.at(-1) - 749) };
    });
    expect([painted.width, painted.height], route).toEqual([1920, 860]);
    expect(Math.max(painted.above, painted.below), `${route} : rien ne dépasse`).toBeGreaterThan(50);
    const body = await art.boundingBox();
    const layer = await overhang.boundingBox();
    const title = await banner.locator('h1').boundingBox();
    expect(body.width / body.height, route).toBeCloseTo(3, 1);
    expect(Math.abs((body.y - layer.y) / body.height - 110 / 640), route).toBeLessThan(0.02);
    expect(title.y, route).toBeGreaterThanOrEqual(body.y);
    expect(title.y + title.height, route).toBeLessThanOrEqual(body.y + body.height);
    // L'écart se mesure depuis le bandeau, sans l'objet : 20 px, comme entre les cartes.
    const neighbours = () => banner.evaluate(element => {
      const visible = node => { const rect = node.getBoundingClientRect(); return rect.width > 1 && rect.height > 1 && getComputedStyle(node).visibility !== 'hidden'; };
      const before = Math.max(...[...document.querySelectorAll('#global-expense-search, #header-group, header details summary')].filter(visible).map(node => {
        const field = node.closest('form') ?? node;
        return field.getBoundingClientRect().bottom;
      }));
      const tops = [];
      for (const node of document.querySelectorAll('main *')) {
        if (!(element.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) || element.contains(node) || !visible(node)) continue;
        const style = getComputedStyle(node);
        if (style.backgroundColor !== 'rgba(0, 0, 0, 0)' || Number.parseFloat(style.borderTopWidth) > 0) tops.push(node.getBoundingClientRect().top);
        for (const child of node.childNodes) if (child.nodeType === Node.TEXT_NODE && child.textContent.trim()) {
          const range = document.createRange();
          range.selectNodeContents(child);
          const text = range.getBoundingClientRect();
          const line = Number.parseFloat(style.lineHeight) || text.height;
          tops.push(text.top - Math.max(0, line - text.height) / 2);
        }
      }
      const box = element.querySelector('.banner-art').getBoundingClientRect();
      return { above: box.top - before, below: Math.min(...tops) - box.bottom };
    });
    await expect.poll(async () => Math.abs((await neighbours()).above - 20), `${route} : écart au-dessus`).toBeLessThanOrEqual(1);
    await expect.poll(async () => Math.abs((await neighbours()).below - 20), `${route} : écart au-dessous`).toBeLessThanOrEqual(1);
    const scale = body.width / 1920;
    expect(painted.above * scale, `${route} : l’objet recouvre l’en-tête`).toBeLessThan(18);
    expect(painted.below * scale, `${route} : l’objet recouvre le contenu`).toBeLessThan(18);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), route).toBe(true);
    heights.push(body.height);
  }
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(1);
});
