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
    await label.click({ clickCount: 3, delay: 30 });
    await expect(page.locator('app-version [role=status]')).toHaveText('La dernière version est déjà installée.');

    // Une nouvelle version arrive : les trois appuis la chargent, sans déconnexion.
    publish('un');
    await label.click({ clickCount: 3, delay: 30 });
    await expect.poll(() => servedBuild(page), { timeout: 40000 }).toBe('un');
    await expect(page.locator('#header-group')).toContainText('Famille recette');
    await expect(page).toHaveURL(/\/dashboard$/);

    // Une version déjà téléchargée mais en attente derrière l'ancienne page est activée aussi.
    publish('deux');
    await page.evaluate(async () => {
      const ready = new Promise(resolve => navigator.serviceWorker.addEventListener('message', event => { if (event.data?.type === 'VERSION_READY') resolve(undefined); }));
      navigator.serviceWorker.controller.postMessage({ action: 'CHECK_FOR_UPDATES', nonce: 1 });
      await ready;
    });
    expect(await servedBuild(page)).toBe('un');
    await label.click({ clickCount: 3, delay: 30 });
    await expect.poll(() => servedBuild(page), { timeout: 40000 }).toBe('deux');
    await expect(page.locator('#header-group')).toContainText('Famille recette');
  } finally { files.forEach((file, index) => writeFileSync(file, originals[index])); }
});
