import { test, expect, login } from './fixtures.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

test('D1 · la scène Dépenses conserve la liste et la vue de saisie', async ({ page }, testInfo) => {
  await login(page);
  await page.goto('/expenses');
  const art = page.locator('header img[src*="expenses-checkout"]:visible');
  await expect(art).toBeVisible();
  await expect.poll(() => art.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
  const expected = testInfo.project.name === 'desktop' ? 'expenses-checkout-desktop.webp' : 'expenses-checkout-mobile-landscape.png';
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
  if (testInfo.project.name !== 'desktop') {
    await expect(page.getByRole('button', { name: 'Ajouter une dépense' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Actions rapides' }).click();
    await page.getByRole('link', { name: 'Ajouter une dépense' }).click();
    const popup = page.getByRole('dialog', { name: 'Nouvelle dépense' });
    await expect(popup).toBeVisible();
    await expect(popup.locator('app-expense-form')).toBeVisible();
    await expect(popup.locator('[name=amount]')).toBeVisible();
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
  const popup = page.getByRole('dialog', { name: 'Nouvelle dépense' });
  await expect(popup).toBeVisible();
  await popup.locator('[name=description]').fill('Essai non enregistré');
  await popup.getByRole('button', { name: 'Fermer la fenêtre' }).click();
  await expect(page.getByText('La dépense en cours n’est pas enregistrée. La quitter abandonnera ce brouillon.')).toBeVisible();
  await page.getByRole('button', { name: 'Garder le brouillon' }).click();
  await expect(popup).toBeVisible();
  await popup.getByRole('button', { name: 'Fermer la fenêtre' }).click();
  await page.getByRole('button', { name: 'Abandonner et quitter' }).click();
  await expect(popup).toBeHidden();
  await expect(page).toHaveURL(/\/expenses$/);
});

test('D1 · le premier écran explique la dernière répartition dès la saisie du montant', async ({ page }, testInfo) => {
  test.skip(![320, 390].includes(page.viewportSize()?.width), 'Parcours mobile');
  await login(page);
  await page.goto('/expenses?action=add');
  const form = page.getByRole('dialog', { name: 'Nouvelle dépense' }).locator('app-expense-form');
  await form.locator('[name=amount]').fill('100');
  const split = form.getByRole('region', { name: 'Répartition proposée' });
  await expect(split).toContainText('Dernière répartition utilisée');
  await expect(split).toContainText('60 %');
  const impact = form.getByRole('region', { name: 'Impact de cette dépense' });
  await expect(impact).toContainText('Vous avez payé');
  await expect(impact).toContainText('100,00 $');
  await expect(impact).toContainText('Vous allez recevoir');
  await expect(impact).toContainText('40,00 $');
  const bounds = await impact.boundingBox();
  expect(bounds.y + bounds.height).toBeLessThan(page.viewportSize().height - 70);
  if (process.env.EXPENSE_BANNER_CAPTURE_DIR) {
    await mkdir(process.env.EXPENSE_BANNER_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.EXPENSE_BANNER_CAPTURE_DIR, `expense-impact-${testInfo.project.name}.png`) });
  }
});
