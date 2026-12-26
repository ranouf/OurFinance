import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { email, password } from '../ui/seed.mjs';

const site = 'dist/ourfinance/browser';
const files = ['index.html', 'ngsw.json', 'version.json'].map(name => `${site}/${name}`);

/** Publie une autre version sur l'hébergement local : nouvelle page, manifeste et numéro. */
function publish(build) {
  const [indexFile, manifestFile, versionFile] = files;
  const html = readFileSync(indexFile, 'utf8').replace(/<meta name="test-build"[^>]*>/, '').replace('</head>', `<meta name="test-build" content="${build}"></head>`);
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  manifest.timestamp = Date.now();
  manifest.hashTable['/index.html'] = createHash('sha1').update(html).digest('hex');
  writeFileSync(indexFile, html);
  writeFileSync(manifestFile, JSON.stringify(manifest));
  writeFileSync(versionFile, JSON.stringify({ version: `2099.01.01-0000+${build}` }));
}
/** Attend la fin des chargements en bas de page : sinon le numéro se déplace entre deux appuis. */
const tapThreeTimes = async page => {
  await expect.poll(() => page.evaluate(async () => {
    const root = document.documentElement;
    window.scrollTo({ top: root.scrollHeight, behavior: 'instant' });
    const height = root.scrollHeight;
    await new Promise(resolve => setTimeout(resolve, 700));
    return root.scrollHeight === height && Math.abs(window.scrollY + window.innerHeight - height) < 2;
  }), { timeout: 20000 }).toBe(true);
  await page.locator('.app-version-label').click({ clickCount: 3, delay: 30 });
};
const servedBuild = page => page.evaluate(() => document.querySelector('meta[name=test-build]')?.getAttribute('content') ?? null).catch(() => 'navigation');

test('trois appuis sur la version chargent la version déployée malgré le service worker', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'pwa-mobile', 'La version est affichée sur téléphone');
  test.setTimeout(90000);
  const originals = files.map(file => readFileSync(file));
  try {
    await page.addInitScript(() => {
      Object.assign(window, { __FIREBASE_DEFAULTS__: { emulatorHosts: { auth: '127.0.0.1:9099', firestore: '127.0.0.1:8080' } } });
    });
    await page.goto('/login');
    await page.locator('#login-email').fill(email);
    await page.locator('#login-password').fill(password);
    await page.locator('form button[type=submit]').click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state), { timeout: 40000 }).toBe('activated');
    const label = page.locator('.app-version-label');
    const { version } = JSON.parse(originals[2].toString());
    await expect(label).toContainText(`v${version.split('+')[0]}`);

    // La version déployée est celle qui tourne.
    await tapThreeTimes(page);
    await expect(page.locator('app-version [role=status]')).toHaveText('La dernière version est déjà installée.');

    // Une nouvelle version arrive : les trois appuis la chargent, sans déconnexion.
    publish('un');
    await tapThreeTimes(page);
    await expect.poll(() => servedBuild(page), { timeout: 40000 }).toBe('un');
    await expect(page.locator('#header-group')).toContainText('Famille recette');
    await expect(page).toHaveURL(/\/dashboard$/);

    // Une version déjà téléchargée mais en attente derrière l'ancienne page est activée aussi.
    publish('deux');
    await page.evaluate(async () => {
      const checked = new Promise(resolve => navigator.serviceWorker.addEventListener('message', event => { if (event.data?.type === 'OPERATION_COMPLETED' && event.data.nonce === 1) resolve(undefined); }));
      navigator.serviceWorker.controller.postMessage({ action: 'CHECK_FOR_UPDATES', nonce: 1 });
      await checked;
    });
    expect(await servedBuild(page)).toBe('un');
    await tapThreeTimes(page);
    await expect.poll(() => servedBuild(page), { timeout: 40000 }).toBe('deux');
    await expect(page.locator('#header-group')).toContainText('Famille recette');
  } finally { files.forEach((file, index) => writeFileSync(file, originals[index])); }
});
