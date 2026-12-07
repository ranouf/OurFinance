import { test, expect, login } from './fixtures.mjs';
import { expectHeaderGroup, selectHeaderGroup } from './header-picker.mjs';
import { email, password, projectId } from './seed.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

async function selectFixtureGroup(page) {
  if (page.viewportSize()?.width < 640) await page.getByRole('button', { name: /Famille recette/ }).click();
  else await selectHeaderGroup(page, 'famille');
  await expectHeaderGroup(page, 'famille');
}

test('S1 · la période confirmée survit à la navigation et le groupe reste celui du shell', async ({ page }, testInfo) => {
  await login(page);
  await selectFixtureGroup(page);
  await page.goto('/statistics');
  const statistics = page.locator('app-statistics-summary');
  if (testInfo.project.name === 'mobile') {
    const art = statistics.locator('img[src*="statistics-family-mobile-wide.webp"]');
    await expect(art).toBeVisible();
    await expect.poll(() => art.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
    const bounds = await art.boundingBox();
    expect(bounds.width / bounds.height).toBeGreaterThan(2.4);
  }
  await expect(statistics.getByRole('button', { name: 'Actualiser' })).toHaveCount(0);
  await expect(statistics.locator('app-dropdown')).toHaveCount(0);
  const period = statistics.locator('app-ui-period-range');
  const trigger = period.getByRole('button', { name: /^Période :/ });
  const initial = await trigger.getAttribute('aria-label');
  if (testInfo.project.name === 'desktop') {
    const title = await statistics.getByRole('heading', { name: 'Statistiques' }).boundingBox();
    const picker = await trigger.boundingBox();
    const groupLabel = await statistics.locator('header p').first().boundingBox();
    const periodLabel = await statistics.getByText('Période', { exact: true }).boundingBox();
    expect(Math.abs(title.y - picker.y)).toBeLessThan(20);
    expect(Math.abs(groupLabel.y - periodLabel.y)).toBeLessThan(10);
  }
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
  await selectFixtureGroup(page);
  await page.evaluate(uid => sessionStorage.setItem(`ourfinance.statistics.period.v1.${uid}.famille`, JSON.stringify({
    start: '2026-11-01', end: '2026-11-30', unit: 'months',
  })), localId);
  await page.goto('/statistics');
  const summary = page.locator('app-statistics-summary');
  const art = summary.locator('header picture img:visible');
  await expect(art).toBeVisible();
  await expect.poll(() => art.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
  const expectedArt = (page.viewportSize()?.width ?? 0) >= 768 ? 'statistics-family-desktop.webp' : 'statistics-family-mobile-wide.webp';
  expect(await art.evaluate(image => new URL(image.currentSrc).pathname)).toContain(expectedArt);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await expect(page.locator('app-balance-summary, app-settlement-form, app-settlement-history')).toHaveCount(0);
  await expect(summary.getByText('10,01', { exact: false }).first()).toBeVisible();
  if (process.env.PR_UI_CAPTURE_DIR) {
    await mkdir(process.env.PR_UI_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `statistics-${testInfo.project.name}.png`), fullPage: true });
  }
  await expect(summary.getByRole('img', { name: /Répartition de.*10,01/ })).toBeVisible();
  await expect(summary.getByRole('region', { name: 'Payé et part attribuée par membre' })).toContainText('Moi');
  await expect(summary.getByRole('region', { name: 'Payé et part attribuée par membre' })).not.toContainText(localId.slice(0, 8));
  await expect(summary.locator('dd.text-emerald-700')).toContainText('5,00');
  await expect(summary.getByRole('link', { name: /Équilibrer les comptes/ })).toHaveAttribute('href', '/balances');
  if (process.env.PR5_CAPTURE_DIR) {
    const base = `http://127.0.0.1:8080/v1/projects/${projectId}/databases/(default)/documents/groups/famille/expenses/`;
    const payments = amount => ({ arrayValue: { values: [{ mapValue: { fields: { userId: { stringValue: localId }, amountMinor: { integerValue: String(amount) } } } }] } });
    const visualRows = [
      ['epicerie-statistiques', 'groceries', 'Épicerie fictive', 24600, '2026-11-16'],
      ['transport-statistiques', 'transport', 'Transport fictif', 15820, '2026-11-17'],
      ['loyer-statistiques', 'rent', 'Loyer fictif', 32000, '2026-11-18'],
    ];
    try {
      for (const [id, categoryId, description, amount, date] of visualRows) {
        const response = await fetch(base + id, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ fields: {
          createdBy: { stringValue: localId }, date: { stringValue: date }, description: { stringValue: description },
          currency: { stringValue: 'CAD' }, amountMinor: { integerValue: String(amount) }, categoryId: { stringValue: categoryId },
          payments: payments(amount), allocations: payments(amount),
        } }) });
        expect(response.ok).toBeTruthy();
      }
      await page.reload();
      await expect(summary.getByRole('img', { name: /Répartition de.*734,21/ })).toBeVisible();
      await mkdir(process.env.PR5_CAPTURE_DIR, { recursive: true });
      await page.screenshot({ path: join(process.env.PR5_CAPTURE_DIR, `statistics-${testInfo.project.name}.png`), fullPage: true });
      await page.screenshot({ path: join(process.env.PR5_CAPTURE_DIR, `statistics-${testInfo.project.name}-viewport.png`) });
    } finally {
      for (const [id] of visualRows) await fetch(base + id, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });
      await page.reload();
      await expect(summary.getByRole('img', { name: /Répartition de.*10,01/ })).toBeVisible();
    }
  }
  await summary.getByRole('button', { name: /Restaurant/ }).click();
  const history = summary.getByRole('link', { name: 'Voir les dépenses' });
  await expect(history).toHaveAttribute('href', /category=restaurant.*from=2026-11-01.*to=2026-11-30/);
  await history.click();
  await expect(page).toHaveURL(/\/expenses\?.*category=restaurant/);
  await expect(page.locator('app-expense-history')).toContainText('Repas de recette');
  await expect(page.locator('app-expense-history').getByRole('button', { name: /Retirer.*Catégorie/ })).toBeVisible();
});

test('S1 · une dette personnelle apparaît en rouge et garde le même total du groupe', async ({ page }) => {
  const address = 'alex@example.invalid';
  const response = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: address, password, returnSecureToken: true }),
  });
  expect(response.ok).toBeTruthy();
  const { localId } = await response.json();
  await login(page, address);
  await selectFixtureGroup(page);
  await page.evaluate(uid => sessionStorage.setItem(`ourfinance.statistics.period.v1.${uid}.famille`, JSON.stringify({
    start: '2026-11-01', end: '2026-11-30', unit: 'months',
  })), localId);
  await page.goto('/statistics');
  const summary = page.locator('app-statistics-summary');
  await expect(summary.getByText('10,01', { exact: false }).first()).toBeVisible();
  await expect(summary.locator('dd.text-red-700')).toContainText('-5,00');
});
