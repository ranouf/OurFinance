import { test, expect, login } from './fixtures.mjs';

const pages = ['dashboard', 'groups', 'expenses', 'balances', 'statistics', 'account/profile', 'account/data'];
const label = page => page.locator('.app-version-label');
const deployed = (page, version) => page.route('**/version.json', route => route.fulfill({ json: { version } }));
/** Attend la fin des chargements en bas de page : sinon le numéro se déplace entre deux appuis. */
const tap = async (page, clickCount) => {
  await expect.poll(() => page.evaluate(async () => {
    const root = document.documentElement;
    window.scrollTo({ top: root.scrollHeight, behavior: 'instant' });
    const height = root.scrollHeight;
    await new Promise(resolve => setTimeout(resolve, 700));
    return root.scrollHeight === height && Math.abs(window.scrollY + window.innerHeight - height) < 2;
  }), { timeout: 20000 }).toBe(true);
  await label(page).click({ clickCount, delay: 30 });
};
const mobileOnly = testInfo => test.skip(testInfo.project.name === 'desktop', 'La barre du bas et la version sont mobiles');

test('VER · le paysage touche la barre du bas et la version reste dégagée juste au-dessus', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  await login(page);
  for (const route of pages) {
    await page.goto(`/${route}`);
    // Le titre de l'Accueil est masqué à certaines largeurs ; sa présence suffit ici.
    await expect(page.locator('main h1').first(), route).toBeAttached();
    const frieze = page.locator('.pop-footer-frieze');
    await expect.poll(() => frieze.evaluate(image => image.complete && image.naturalWidth), route).toBeGreaterThan(0);
    const edges = () => page.evaluate(() => {
      const bottom = document.querySelector('.pop-footer-frieze').getBoundingClientRect().bottom;
      const bar = document.querySelector('[data-bottom-bar]').getBoundingClientRect();
      return { bottom, top: bar.height ? bar.top : innerHeight };
    });
    if (testInfo.project.name === 'desktop') {
      const { bottom, top } = await edges();
      expect.soft(Math.abs(bottom - top), route).toBeLessThan(1);
      await expect.soft(label(page), route).toBeHidden();
      continue;
    }
    for (const end of [false, true]) {
      await page.evaluate(toEnd => window.scrollTo({ top: toEnd ? document.documentElement.scrollHeight : 0, behavior: 'instant' }), end);
      const { bottom, top } = await edges();
      expect.soft(bottom - top, `${route} : espace sous le paysage`).toBeGreaterThanOrEqual(0);
      expect.soft(bottom - top, `${route} : paysage coupé par la barre`).toBeLessThanOrEqual(2);
    }
    // En bas de page, aucun élément ne recouvre la zone d'appui.
    await expect.configure({ soft: true }).poll(() => page.evaluate(() => {
      window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
      const button = document.querySelector('.app-version-label');
      const box = button.getBoundingClientRect();
      const bar = document.querySelector('[data-bottom-bar]').getBoundingClientRect();
      return {
        free: [[box.left + 3, box.top + 3], [box.right - 3, box.bottom - 4]].every(([x, y]) => button.contains(document.elementFromPoint(x, y))),
        touch: box.width >= 44 && box.height >= 44,
        above: Math.abs(box.bottom - bar.top) <= 2,
        right: innerWidth - box.right <= 28,
        overflow: document.documentElement.scrollWidth > innerWidth,
      };
    }), route).toEqual({ free: true, touch: true, above: true, right: true, overflow: false });
  }
});

test('VER · un ou deux appuis ne font rien, trois appuis signalent la dernière version', async ({ page }, testInfo) => {
  mobileOnly(testInfo);
  await login(page);
  let requests = 0;
  await page.route('**/version.json', route => { requests++; return route.fulfill({ json: { version: 'dev' } }); });
  await expect(label(page)).toContainText('dev');
  await tap(page, 2);
  await page.waitForTimeout(1200);
  await tap(page, 1);
  await page.waitForTimeout(1200);
  expect(requests).toBe(0);
  await expect(page.locator('app-version [role=status]')).toHaveCount(0);
  await tap(page, 3);
  await expect(page.locator('app-version [role=status]')).toHaveText('La dernière version est déjà installée.');
  expect(requests).toBe(1);
  await expect(page.locator('app-version [role=status]')).toHaveCount(0, { timeout: 8000 });
});

test('VER · trois appuis rechargent la version déployée sans déconnecter', async ({ page }, testInfo) => {
  mobileOnly(testInfo);
  await login(page);
  await deployed(page, '2099.01.01-0000+abcdef0');
  await page.evaluate(() => { window.beforeUpdate = true; });
  await tap(page, 3);
  await expect.poll(() => page.evaluate(() => window.beforeUpdate).catch(() => true)).toBeUndefined();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('#header-group')).toContainText('Famille recette');
});

test('VER · sans connexion, trois appuis l’indiquent et ne rechargent pas', async ({ page }, testInfo) => {
  mobileOnly(testInfo);
  await login(page);
  await page.route('**/version.json', route => route.abort());
  await page.evaluate(() => { window.beforeUpdate = true; });
  await tap(page, 3);
  await expect(page.locator('app-version [role=alert]')).toContainText('Pas de connexion');
  expect(await page.evaluate(() => window.beforeUpdate)).toBe(true);
});

test('VER · une saisie en cours est protégée avant la mise à jour', async ({ page }, testInfo) => {
  mobileOnly(testInfo);
  await login(page);
  await page.goto('/account/profile');
  await deployed(page, '2099.01.01-0000+abcdef0');
  await page.evaluate(() => { window.beforeUpdate = true; });
  await page.locator('#profile-name').fill('Nom en cours de saisie');
  await tap(page, 3);
  const dialog = page.getByRole('dialog', { name: 'Mettre à jour maintenant ?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Plus tard' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('#profile-name')).toHaveValue('Nom en cours de saisie');
  expect(await page.evaluate(() => window.beforeUpdate)).toBe(true);
  await tap(page, 3);
  await dialog.getByRole('button', { name: 'Mettre à jour', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.beforeUpdate).catch(() => true)).toBeUndefined();
  await expect(page).toHaveURL(/\/account\/profile$/);
});
