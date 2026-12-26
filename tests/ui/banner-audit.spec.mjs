import { test, expect, login } from './fixtures.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const pages = [
  ['dashboard', 'Accueil'],
  ['groups', 'Groupes'],
  ['expenses', 'Dépenses'],
  ['balances', 'Soldes'],
  ['statistics', 'Statistiques'],
  ['account', 'Compte'],
  ['account/profile', 'Profil'],
  ['account/preferences', 'Préférences'],
  ['account/security', 'Sécurité'],
  ['account/data', 'Données'],
];

test('captures et dimensions des pages authentifiées', async ({ page }, testInfo) => {
  test.setTimeout(90000);
  test.skip(testInfo.project.name === 'petit-mobile');
  const destination = process.env.BANNER_AUDIT_DIR;
  if (destination) await mkdir(destination, { recursive: true });
  await login(page);
  const measurements = [];
  for (const [route, label] of pages) {
    await page.goto(`/${route}`);
    // Sur mobile, /account ouvre directement Profil.
    await expect(page).toHaveURL(new RegExp(`/${route === 'account' && testInfo.project.name === 'mobile' ? 'account/profile' : route}$`));
    await expect(page.locator('main').first()).toBeVisible();
    const isAccount = route.startsWith('account');
    if (isAccount) {
      await expect(page.locator('header app-ui-autocomplete')).toHaveCount(0);
      await expect(page.locator('#header-group')).toHaveCount(0);
    } else {
      await expect(page.locator('header').getByRole('combobox', { name: 'Rechercher' })).toBeVisible();
      await expect(page.locator('header').getByRole('combobox', { name: 'Choisir un groupe' })).toBeVisible();
    }
    if (route === 'groups') {
      await expect(page.getByRole('combobox', { name: 'Rechercher' })).toBeVisible();
      await expect(page.getByRole('combobox', { name: 'Choisir un groupe' })).toBeVisible();
      await expect(page.locator('#group-detail')).toBeVisible();
      if (testInfo.project.name === 'mobile') {
        const search = await page.getByRole('search').boundingBox();
        const picker = await page.getByRole('combobox', { name: 'Choisir un groupe' }).boundingBox();
        expect(search?.width).toBeGreaterThan((picker?.width ?? 0) - 2);
      }
    }
    if (route === 'account/data') {
      const tabs = page.locator('app-ui-tabs');
      await expect(tabs.getByRole('tab', { name: 'Importer' })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByText('Choisis une opération pour tes données.')).toHaveCount(0);
      for (const [tab, heading] of [['Sauvegarder', 'Sauvegarder'], ['Restaurer', 'Restaurer'], ['Importer', 'Importer un historique']]) {
        await tabs.getByRole('tab', { name: tab }).click();
        await expect(tabs.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true');
        await expect(tabs.locator('xpath=ancestor::section[1]').getByRole('heading', { name: heading })).toBeVisible();
      }
    }
    await page.locator('main app-ui-banner img').first().waitFor({ state: 'visible' }).catch(() => {});
    await page.locator('main app-ui-banner img').first().evaluate(async image => {
      if (!image.complete) await new Promise(resolve => {
        image.addEventListener('load', resolve, { once: true });
        image.addEventListener('error', resolve, { once: true });
      });
    }).catch(() => {});
    if (destination) await page.screenshot({ path: join(destination, `${route.replaceAll('/', '-')}-${testInfo.project.name}.png`), fullPage: true });
    const geometry = await page.locator('main').first().evaluate(main => {
      const image = [...main.querySelectorAll('img')].find(element => {
        const source = element.getAttribute('src') ?? '';
        return /dashboard-welcome|groups-welcome|expenses-checkout|balances-scooter|statistics-family|account-park/.test(source) && element.getBoundingClientRect().width > 0;
      });
      const box = image?.getBoundingClientRect();
      // Sur ordinateur, le bandeau mobile de l'Accueil est dans la page mais masqué.
      const zone = [...main.querySelectorAll('app-ui-banner .banner-art')]
        .map(element => element.getBoundingClientRect()).find(rect => rect.width > 0);
      const mainBox = main.getBoundingClientRect();
      return { mainX: mainBox.x, mainY: mainBox.y, mainWidth: mainBox.width,
        title: [...main.querySelectorAll('app-ui-banner h1')].map(element => ({
          size: getComputedStyle(element).fontSize, weight: getComputedStyle(element).fontWeight,
          inside: !!zone && element.getBoundingClientRect().top >= zone.top && element.getBoundingClientRect().bottom <= zone.bottom,
        })),
        zoneY: zone?.y ?? null,
        zoneHeight: zone?.height ?? null,
        zoneRight: zone?.right ?? null,
        banner: box ? { x: box.x, y: box.y, width: box.width, height: box.height, source: image.getAttribute('src') } : null };
    });
    const searchBox = isAccount ? null : await page.locator('header app-ui-autocomplete').boundingBox();
    if (testInfo.project.name === 'desktop' && geometry.zoneRight !== null && geometry.banner) {
      expect(geometry.banner.x + geometry.banner.width).toBeGreaterThanOrEqual(geometry.zoneRight - 2);
    }
    measurements.push({ route, label, ...geometry, search: searchBox ? { x: searchBox.x, width: searchBox.width } : null });
  }
  if (destination) await writeFile(join(destination, `measurements-${testInfo.project.name}.json`), JSON.stringify(measurements, null, 2));
  const titles = measurements.filter(page => page.route !== 'dashboard').map(page => page.title);
  expect(titles.every(title => title.length === 1 && title[0].inside), 'un seul titre, dans chaque bandeau').toBe(true);
  expect(new Set(titles.map(([title]) => `${title.size}/${title.weight}`)).size, 'même typographie de titre partout').toBe(1);
  const bannerHeights = measurements.map(page => page.zoneHeight).filter(height => height !== null && height > 0);
  expect(bannerHeights.length).toBeGreaterThanOrEqual(5);
  expect(Math.max(...bannerHeights) - Math.min(...bannerHeights)).toBeLessThan(2);
  if (testInfo.project.name === 'desktop') {
    const searches = measurements.map(page => page.search).filter(Boolean);
    expect(Math.max(...searches.map(search => search.x)) - Math.min(...searches.map(search => search.x))).toBeLessThan(2);
    expect(Math.max(...searches.map(search => search.width)) - Math.min(...searches.map(search => search.width))).toBeLessThan(2);
    const dashboard = measurements.find(page => page.route === 'dashboard');
    const zonePositions = measurements.map(page => page.zoneY).filter(y => y !== null);
    expect(dashboard?.banner).toBeTruthy();
    expect(Math.max(...zonePositions, dashboard.banner.y) - Math.min(...zonePositions, dashboard.banner.y)).toBeLessThan(2);
    expect(Math.abs(dashboard.banner.height - bannerHeights[0])).toBeLessThan(2);
  }
  if (testInfo.project.name === 'mobile') {
    const zones = measurements.filter(page => page.zoneY !== null && page.zoneHeight !== null)
      .map(page => ({ account: page.route.startsWith('account'), y: page.zoneY, height: page.zoneHeight }));
    expect(zones.length).toBeGreaterThanOrEqual(5);
    // Sans recherche ni sélecteur de groupe, le bandeau de Mon compte remonte juste sous le logo.
    const accountY = zones.filter(zone => zone.account).map(zone => zone.y);
    const otherY = zones.filter(zone => !zone.account).map(zone => zone.y);
    for (const positions of [accountY, otherY]) expect(Math.max(...positions) - Math.min(...positions)).toBeLessThan(2);
    expect(Math.max(...accountY)).toBeLessThan(Math.min(...otherY) - 80);
    expect(Math.max(...zones.map(zone => zone.height)) - Math.min(...zones.map(zone => zone.height))).toBeLessThan(2);
  }
});
