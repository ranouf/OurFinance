import { test, expect } from '@playwright/test';
import { email, password } from '../ui/seed.mjs';

test('la PWA de production sert le shell hors ligne sans exposer le groupe après déconnexion', async ({ page, context }) => {
  const authResponses = [];
  const authRequests = [];
  page.on('request', request => {
    const { hostname, pathname } = new URL(request.url());
    if (pathname.includes('identitytoolkit')) authRequests.push(`${hostname}${pathname}`);
  });
  page.on('requestfailed', request => {
    const { hostname, pathname } = new URL(request.url());
    if (pathname.includes('identitytoolkit')) authResponses.push(`${hostname}${pathname}:failed`);
  });
  page.on('response', response => {
    const { hostname, pathname } = new URL(response.url());
    if (pathname.includes('identitytoolkit')) authResponses.push(`${hostname}${pathname}:${response.status()}`);
  });
  await page.addInitScript(() => {
    Object.assign(window, { __FIREBASE_DEFAULTS__: {
      emulatorHosts: { auth: '127.0.0.1:9099', firestore: '127.0.0.1:8080' },
    } });
  });
  await page.goto('/login');
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.locator('form button[type=submit]').click();
  try { await expect(page).toHaveURL(/\/dashboard$/); }
  catch (error) { throw new Error(`${error.message}\nAuth requests: ${authRequests.join(', ') || 'aucune'}\nAuth HTTP: ${authResponses.join(', ') || 'aucune réponse'}\nUI: ${(await page.locator('app-ui-alert').allTextContents()).join(' | ')}`); }
  await expect(page.locator('#header-group')).toContainText('Famille recette');

  await expect.poll(async () => page.evaluate(() => navigator.serviceWorker.controller?.state)).toBe('activated');
  const cacheKeys = await page.evaluate(async () => caches.keys());
  expect(cacheKeys.some(key => key.startsWith('ngsw:'))).toBe(true);
  const cachedRequests = await page.evaluate(async () => (await Promise.all(
    (await caches.keys()).map(async key => (await (await caches.open(key)).keys()).map(request => request.url)),
  )).flat());
  expect(cachedRequests.some(url => /firestore|identitytoolkit|\/groups\/|\/receipts\//.test(url))).toBe(false);

  await page.locator('app-application-layout header details summary').click();
  await page.getByRole('button', { name: 'Déconnexion', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Se déconnecter' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await context.setOffline(true);
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByText('Famille recette')).toHaveCount(0);
  await context.setOffline(false);
  await page.locator('#login-email').fill('alex@example.invalid');
  await page.locator('#login-password').fill(password);
  await page.locator('form button[type=submit]').click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto('/groups');
  await expect(page.locator('#header-group')).toContainText('Famille recette');
  await page.locator('#header-group').click();
  await expect(page.getByRole('option')).toHaveCount(1);
  await expect(page.getByText('Voyage recette')).toHaveCount(0);
});

test('la galerie de composants reste absente du build de production', async ({ page }) => {
  await page.goto('/ui/components');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('app-gallery')).toHaveCount(0);
});
