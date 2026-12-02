import { test, expect, login } from './fixtures.mjs';

test('A1 · Compte sépare profil, préférences, sécurité, activité et données', async ({ page }) => {
  await login(page);
  await page.goto('/account');
  const account = page.locator('main').last();
  await expect(account.getByRole('navigation', { name: 'Mon compte' })).toBeVisible();
  if ((page.viewportSize()?.width ?? 0) < 768) await expect(account.locator('app-profile-panel')).toBeHidden();
  await account.getByRole('link', { name: 'Profil', exact: true }).click();
  await expect(page).toHaveURL(/\/account\/profile$/);
  await expect(account.locator('[name=profileName]')).toBeVisible();
  await expect(account.locator('#profile-language')).toHaveCount(0);

  await page.goto('/account/preferences');
  await expect(account.locator('#profile-language')).toBeVisible();
  await expect(account.locator('#profile-zone')).toBeVisible();
  await expect(account.locator('[name=profileName]')).toHaveCount(0);

  await page.goto('/account/security');
  await expect(account.getByRole('heading', { name: 'Méthodes de connexion' })).toBeVisible();
  await expect(account.getByRole('button', { name: 'Déconnexion' })).toBeVisible();

  await page.goto('/account/activity');
  await expect(account.locator('app-activity-history')).toBeVisible();

  await page.goto('/account/data');
  for (const [view, panel] of [['import', 'app-import-panel'], ['export', 'app-export-panel'], ['backup', 'app-export-panel'], ['restore', 'app-restore-panel']]) {
    await account.getByRole('link', { name: { import: 'Importer', export: 'Exporter', backup: 'Sauvegarder', restore: 'Restaurer' }[view], exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/account/data\\?view=${view}`));
    await expect(account.locator(panel)).toBeVisible();
  }
});

test('A1 · les anciennes ancres Compte ouvrent leur section dédiée', async ({ page }) => {
  await login(page);
  await page.goto('/account#activity');
  await expect(page).toHaveURL(/\/account\/activity$/);
  await page.goto('/account#import-expenses');
  await expect(page).toHaveURL(/\/account\/data\?view=import$/);
  await page.goto('/account#export-history');
  await expect(page).toHaveURL(/\/account\/data\?view=export$/);
});
