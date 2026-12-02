import { test, expect, login } from './fixtures.mjs';
import { email, password } from './seed.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

test('S1 · la période confirmée survit à la navigation et le groupe reste celui du shell', async ({ page }) => {
  await login(page);
  await page.goto('/statistics');
  const statistics = page.locator('app-statistics-summary');
  await expect(statistics.locator('app-dropdown')).toHaveCount(0);
  const period = statistics.locator('app-ui-period-range');
  const trigger = period.getByRole('button', { name: /^Période :/ });
  const initial = await trigger.getAttribute('aria-label');
  await trigger.click();
  const dialog = page.getByRole('dialog', { name: 'Choisir une période' });
  await dialog.getByRole('button', { name: 'Mois précédents' }).click();
  await dialog.locator('button[aria-pressed]').filter({ hasText: /janvier|January/ }).first().click();
  await dialog.getByRole('button', { name: 'Appliquer' }).click();
  const chosen = await trigger.getAttribute('aria-label');
  expect(chosen).not.toBe(initial);
  await page.goto('/groups');
  await page.goto('/statistics');
  await expect(statistics.getByRole('button', { name: chosen })).toBeVisible();
});

test('S1 · les chiffres du serveur concordent entre KPI, anneau et comparaison', async ({ page }, testInfo) => {
  const response = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  expect(response.ok).toBeTruthy();
  const { localId } = await response.json();
  await login(page);
  await page.evaluate(uid => sessionStorage.setItem(`ourfinance.statistics.period.v1.${uid}.famille`, JSON.stringify({
    start: '2026-11-01', end: '2026-11-30', unit: 'months',
  })), localId);
  await page.goto('/statistics');
  const summary = page.locator('app-statistics-summary');
  await expect(summary.getByText('10,01', { exact: false }).first()).toBeVisible();
  await expect(summary.getByRole('img', { name: /Répartition de.*10,01/ })).toBeVisible();
  await expect(summary.getByRole('region', { name: 'Payé et part attribuée par membre' })).toContainText('Moi');
  await expect(summary.getByRole('region', { name: 'Payé et part attribuée par membre' })).not.toContainText(localId.slice(0, 8));
  await expect(summary.getByRole('link', { name: /Équilibrer les comptes/ })).toHaveAttribute('href', '#settlement-form');
  if (process.env.PR5_CAPTURE_DIR) {
    await mkdir(process.env.PR5_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.PR5_CAPTURE_DIR, `statistics-${testInfo.project.name}.png`), fullPage: true });
    await page.screenshot({ path: join(process.env.PR5_CAPTURE_DIR, `statistics-${testInfo.project.name}-viewport.png`) });
  }
  await summary.getByRole('button', { name: /Restaurant/ }).click();
  const history = summary.getByRole('link', { name: 'Voir les dépenses' });
  await expect(history).toHaveAttribute('href', /category=restaurant.*from=2026-11-01.*to=2026-11-30/);
  await history.click();
  await expect(page).toHaveURL(/\/expenses\?.*category=restaurant/);
  await expect(page.locator('app-expense-history')).toContainText('Repas de recette');
  await expect(page.locator('app-expense-history').getByRole('button', { name: /Retirer.*Catégorie/ })).toBeVisible();
});
