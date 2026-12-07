import { test, expect, login } from './fixtures.mjs';
import { join } from 'node:path';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==', 'base64');

test('Une ligne d’historique ouvre l’édition et le reçu reste dans le modal mobile', async ({ page }, testInfo) => {
  await login(page);
  await page.goto('/expenses');
  const row = page.locator('#expense-repas');
  await expect(row.locator('summary')).toContainText('›');
  await row.locator('summary').click();
  const form = page.locator('app-expense-form');
  const mobile = (page.viewportSize()?.width ?? 0) < 1280;
  await expect(form.locator('section[aria-label="Modifier la dépense"]')).toBeVisible();
  await expect(form.locator('[name=mobileDescription]')).toHaveValue('Repas de recette');
  await expect(form.getByRole('navigation', { name: 'Modifier la dépense' })).toHaveCount(0);
  if (process.env.PR_UI_CAPTURE_DIR && ['mobile', 'desktop'].includes(testInfo.project.name)) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `expense-edit-${testInfo.project.name}.png`), fullPage: !mobile });
  if (mobile) {
    await expect(form.getByRole('dialog', { name: 'Modifier la dépense' })).toBeVisible();
    await form.getByRole('button', { name: /Ajouter un reçu|Voir ou modifier le reçu/ }).click();
    await expect(form.getByRole('heading', { name: 'Reçu de la dépense' })).toBeVisible();
    await expect(form.locator('[name=mobileDescription]')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible();
    await expect(form.locator('input[capture="environment"]')).toHaveCount(1);
    await form.getByRole('button', { name: /Ajouter un reçu|Remplacer le reçu/ }).click();
    await expect(form.locator('button').filter({ hasText: 'Appareil photo' })).toBeVisible();
    await expect(form.locator('button').filter({ hasText: 'Photos et fichiers' })).toBeVisible();
    if (process.env.PR_UI_CAPTURE_DIR && testInfo.project.name === 'mobile') await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-edit-receipt-choices-mobile.png') });
    await form.locator('input[type=file]:not([capture])').setInputFiles({ name: 'ticket.png', mimeType: 'image/png', buffer: png });
    await expect(form.getByText('ticket.png')).toBeVisible();
    if (process.env.PR_UI_CAPTURE_DIR && testInfo.project.name === 'mobile') await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-edit-receipt-mobile.png') });
    await form.getByRole('button', { name: 'Retour' }).click();
    await expect(form.locator('[name=mobileDescription]')).toHaveValue('Repas de recette');
    await form.getByRole('button', { name: 'Voir ou modifier le reçu' }).click();
    await form.getByRole('button', { name: 'Supprimer le reçu' }).click();
    await expect(form.getByText('ticket.png')).toHaveCount(0);
  } else {
    await expect(form.getByRole('region', { name: 'Modifier la dépense' })).toBeVisible();
    await form.getByRole('button', { name: 'Ajouter un reçu' }).click();
    await expect(form.getByRole('button', { name: 'Retour' })).toBeVisible();
    await expect(form.locator('input[capture="environment"]')).toHaveCount(1);
    await form.locator('input[type=file]:not([capture])').setInputFiles({ name: 'ticket.png', mimeType: 'image/png', buffer: png });
    await expect(form.getByText('ticket.png')).toBeVisible();
    if (process.env.PR_UI_CAPTURE_DIR && testInfo.project.name === 'desktop') await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-edit-receipt-desktop.png'), fullPage: true });
    await form.getByRole('button', { name: 'Supprimer le reçu' }).click();
    await expect(form.getByText('ticket.png')).toHaveCount(0);
  }
});
