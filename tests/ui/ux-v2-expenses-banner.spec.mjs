import { test, expect, login } from './fixtures.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

test('D1 · la scène Dépenses conserve la liste et la vue de saisie', async ({ page }, testInfo) => {
  await login(page);
  await page.goto('/expenses');
  const art = page.locator('header img[src*="expenses-checkout"]:visible');
  await expect(art).toBeVisible();
  await expect.poll(() => art.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
  const expected = testInfo.project.name === 'desktop' ? 'expenses-checkout-desktop.webp' : 'expenses-checkout-mobile-spaced.webp';
  expect(await art.evaluate(image => new URL(image.currentSrc).pathname)).toContain(expected);
  if (testInfo.project.name !== 'desktop') {
    const imageBounds = await art.boundingBox();
    const titleBounds = await page.locator('header h1:visible').boundingBox();
    expect(imageBounds.width / imageBounds.height).toBeGreaterThan(2.2);
    expect(titleBounds.x + titleBounds.width).toBeLessThan(imageBounds.x + imageBounds.width * .48);
  }
  await expect(page.locator('app-expense-history').getByText('Repas de recette')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  if (testInfo.project.name === 'mobile') {
    const firstExpense = page.locator('#expense-repas');
    await firstExpense.scrollIntoViewIfNeeded();
    await expect(firstExpense).toBeInViewport({ ratio: 0.5 });
  }
  if (process.env.EXPENSE_BANNER_CAPTURE_DIR) {
    await mkdir(process.env.EXPENSE_BANNER_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.EXPENSE_BANNER_CAPTURE_DIR, `expenses-${testInfo.project.name}.png`) });
  }
  await page.getByText('Plus de filtres', { exact: true }).click();
  await expect(page.locator('[name=historyFrom]')).toBeVisible();
  await expect(page.locator('[name=historyTo]')).toBeVisible();
  await expect(page.locator('#history-participant')).toBeVisible();
  await expect(page.locator('[name=historyAmountMin]')).toBeVisible();
  await expect(page.locator('[name=historyAmountMax]')).toBeVisible();
  await expect(page.locator('app-expense-history').getByText('Statut', { exact: true })).toHaveCount(0);
  // Sur ordinateur, la recherche et la catégorie partagent la même rangée.
  const searchRow = await page.locator('[name=historySearch]').locator(testInfo.project.name === 'desktop' ? 'xpath=../../..' : 'xpath=../..').boundingBox();
  const expanded = await page.locator('app-expense-history details').first().boundingBox();
  expect(Math.abs(searchRow.x - expanded.x)).toBeLessThan(2);
  expect(Math.abs(searchRow.x + searchRow.width - expanded.x - expanded.width)).toBeLessThan(2);
  if (process.env.EXPENSE_BANNER_CAPTURE_DIR) {
    if (testInfo.project.name === 'mobile') await page.evaluate(() => window.scrollBy(0, 140));
    await page.screenshot({ path: join(process.env.EXPENSE_BANNER_CAPTURE_DIR, `expenses-filters-open-${testInfo.project.name}.png`) });
  }
  await page.locator('[name=historyAmountMin]').fill('11');
  await expect(page.locator('app-expense-history').getByText('Repas de recette')).toHaveCount(0);
  const reset = page.getByRole('button', { name: 'Réinitialiser les filtres' });
  await expect(reset.locator('svg')).toHaveAttribute('lucideIcon', 'rotate-ccw');
  await expect(reset).toHaveAttribute('aria-label', 'Réinitialiser les filtres');
  if (testInfo.project.name === 'desktop') {
    expect((await reset.boundingBox()).width).toBe(44);
    await expect(reset.locator('span')).toBeHidden();
    const max = await page.locator('[name=historyAmountMax]').boundingBox();
    const button = await reset.boundingBox();
    expect(button.x).toBeGreaterThan(max.x + max.width);
    expect(button.x - max.x - max.width).toBeLessThan(20);
    expect(Math.abs(button.y - max.y)).toBeLessThan(2);
  } else {
    await expect(reset.locator('span')).toBeVisible();
    await expect(reset.locator('span')).toHaveText('Réinitialiser les filtres');
  }
  await reset.click();
  await expect(page.locator('[name=historyAmountMin]')).toHaveValue('');
  await expect(reset).toBeEnabled();
  await expect(page.locator('app-expense-history').getByText('Repas de recette')).toBeVisible();
  await page.locator('[name=historyAmountMax]').fill('10');
  await expect(page.locator('app-expense-history').getByText('Repas de recette')).toHaveCount(0);
  await reset.click();
  await expect(page.locator('[name=historyAmountMax]')).toHaveValue('');
  await page.locator('[name=historyAmountMin]').fill('20');
  await page.locator('[name=historyAmountMax]').fill('10');
  await expect(page.getByRole('alert').filter({ hasText: 'minimum inférieur ou égal au maximum' })).toBeVisible();
  await reset.click();
  await expect(page.getByRole('alert').filter({ hasText: 'minimum inférieur ou égal au maximum' })).toHaveCount(0);
  await expect(page.locator('app-expense-history').getByText('Repas de recette')).toBeVisible();
  if (testInfo.project.name !== 'desktop') {
    await expect(page.getByRole('button', { name: 'Ajouter une dépense' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Actions rapides' }).click();
    await page.getByRole('link', { name: 'Ajouter une dépense' }).click();
    const popup = page.getByRole('dialog', { name: 'Ajouter une dépense' });
    await expect(popup).toBeVisible();
    await expect(popup.locator('[name=mobileAmount]')).toBeVisible();
    await expect(popup.getByText('Montant à préciser')).toHaveCount(0);
    await expect(popup.locator('li strong.text-pop-muted')).toHaveCount(2);
    await expect(popup.locator('li strong.text-pop-muted')).toHaveText(['—', '—']);
    if (process.env.EXPENSE_BANNER_CAPTURE_DIR && testInfo.project.name === 'mobile') await page.screenshot({ path: join(process.env.EXPENSE_BANNER_CAPTURE_DIR, 'expense-popup-neutral-mobile.png') });
    await popup.locator('[name=mobileAmount]').fill('100');
    await expect(popup.locator('li strong.text-emerald-700')).toHaveCount(2);
    await expect(art).toHaveCount(1);
    if (testInfo.project.name === 'mobile' || testInfo.project.name === 'petit-mobile') {
      const bounds = await popup.boundingBox();
      expect(bounds.width).toBe(page.viewportSize().width);
      expect(bounds.height).toBeLessThan(page.viewportSize().height);
      expect(bounds.y + bounds.height).toBeLessThan(page.viewportSize().height - 55);
    }
    if (process.env.EXPENSE_BANNER_CAPTURE_DIR) await page.screenshot({ path: join(process.env.EXPENSE_BANNER_CAPTURE_DIR, `expense-popup-${testInfo.project.name}.png`) });
  }
});

test('D1 · fermer le popup protège une dépense commencée', async ({ page }) => {
  test.skip(page.viewportSize()?.width !== 390, 'Parcours mobile à 390 px');
  await login(page);
  await page.goto('/expenses?action=add');
  const popup = page.getByRole('dialog', { name: 'Ajouter une dépense' });
  await expect(popup).toBeVisible();
  await expect(popup.locator('li').first()).toBeVisible();
  await popup.locator('[name=mobileDescription]').fill('Essai non enregistré');
  await popup.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('dialog', { name: 'Quitter la dépense ?' }).getByText('Ce qui n’est pas encore enregistré dans la dépense en cours sera perdu.')).toBeVisible();
  await page.getByRole('button', { name: 'Garder le brouillon' }).click();
  await expect(popup).toBeVisible();
  await expect(popup.locator('[name=mobileDescription]')).toHaveValue('Essai non enregistré');
});
