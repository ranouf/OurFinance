import { test, expect, login } from './fixtures.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

async function capture(page, project, name) {
  if (!process.env.PR7_CAPTURE_DIR || !['desktop', 'mobile'].includes(project)) return;
  await mkdir(process.env.PR7_CAPTURE_DIR, { recursive: true });
  await page.screenshot({ path: join(process.env.PR7_CAPTURE_DIR, `account-${name}-${project}.png`), fullPage: true });
}

test('A1 · Compte sépare profil, préférences, sécurité et données', async ({ page }, testInfo) => {
  await login(page);
  await page.locator('header details summary').click();
  await capture(page, testInfo.project.name, 'profile-menu');
  await page.locator('header details').getByRole('link', { name: 'Profil', exact: true }).click();
  await expect(page).toHaveURL(/\/account\/profile$/);
  await page.goto('/account');
  const account = page.locator('main').last();
  await expect(account.getByRole('navigation', { name: 'Mon compte' })).toBeVisible();
  await expect(account.getByRole('navigation', { name: 'Mon compte' }).getByRole('link')).toHaveCount(4);
  if (testInfo.project.name === 'mobile') await capture(page, testInfo.project.name, 'index');
  if ((page.viewportSize()?.width ?? 0) < 768) await expect(account.locator('app-profile-panel')).toBeHidden();
  await account.getByRole('link', { name: 'Profil', exact: true }).click();
  await expect(page).toHaveURL(/\/account\/profile$/);
  await expect(account.locator('[name=profileName]')).toBeVisible();
  await expect(account.locator('#profile-language')).toHaveCount(0);
  await capture(page, testInfo.project.name, 'profile');

  await page.goto('/account/preferences');
  await expect(account.locator('#profile-language')).toBeVisible();
  await expect(account.locator('#profile-zone')).toBeVisible();
  await expect(account.locator('[name=profileName]')).toHaveCount(0);
  await capture(page, testInfo.project.name, 'preferences');

  await page.goto('/account/security');
  await expect(account.getByRole('heading', { name: 'Méthodes de connexion' })).toBeVisible();
  await expect(account.getByRole('button', { name: 'Déconnexion' })).toBeVisible();
  await capture(page, testInfo.project.name, 'security');

  await page.goto('/account/data');
  const dataNav = account.getByRole('navigation', { name: 'Données' });
  await expect(dataNav.locator('a')).toHaveCount(3);
  const tabPositions = await dataNav.locator('a').evaluateAll(links => links.map(link => link.offsetTop));
  expect(new Set(tabPositions).size).toBe(1);
  for (const [view, panel] of [['import', 'app-import-panel'], ['backup', 'app-export-panel'], ['restore', 'app-restore-panel']]) {
    await account.getByRole('link', { name: { import: 'Importer', backup: 'Sauvegarder', restore: 'Restaurer' }[view], exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/account/data\\?view=${view}`));
    await expect(account.locator(panel)).toBeVisible();
    if (view === 'backup') {
      await expect(account.getByRole('checkbox', { name: 'Inclure les reçus privés' })).toBeChecked();
      await expect(account.locator('#export-kind')).toHaveCount(0);
      await expect(account.locator('app-export-panel')).toContainText('Famille recette · CAD');
      await expect(account.locator('app-export-panel')).toContainText('Voyage recette · EUR');
      await account.getByRole('checkbox', { name: 'Inclure les reçus privés' }).uncheck();
      await expect(account.locator('app-export-panel')).toContainText('leurs pièces jointes ne seront pas restaurées');
      await account.getByRole('checkbox', { name: 'Inclure les reçus privés' }).check();
    }
    if (view === 'backup' && (page.viewportSize()?.width ?? 0) <= 390) {
      const panelWidth = await account.locator(panel).evaluate(element => element.getBoundingClientRect().width);
      const buttonWidth = await account.getByRole('button', { name: 'Télécharger la sauvegarde' }).evaluate(element => element.getBoundingClientRect().width);
      expect(buttonWidth).toBeGreaterThan(panelWidth * 0.75);
    }
    await capture(page, testInfo.project.name, view);
  }
});

test('A1 · les anciennes ancres Compte ouvrent leur section dédiée', async ({ page }) => {
  await login(page);
  await page.goto('/account#activity');
  await expect(page).toHaveURL(/\/groups$/);
  if ((page.viewportSize()?.width ?? 0) < 1024) await page.locator('[id^="group-card-"]').first().click();
  await expect(page.locator('app-activity-history')).toBeVisible();
  await page.goto('/account#import-expenses');
  await expect(page).toHaveURL(/\/account\/data\?view=import$/);
  await page.goto('/account#export-history');
  await expect(page).toHaveURL(/\/account\/data\?view=export$/);
});
