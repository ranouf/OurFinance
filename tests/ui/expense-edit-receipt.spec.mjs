import { test, expect, login } from './fixtures.mjs';
import { join } from 'node:path';

async function ticketImage(page) {
  await page.setContent('<div id="ticket" style="box-sizing:border-box;width:260px;height:360px;padding:24px;background:#fffdf4;color:#31235a;font:16px Arial;text-align:center;border:1px solid #ddd"><h2>REÇU FICTIF</h2><p>Le Marché</p><hr><p>Repas de recette</p><p>19 nov. 2026</p><hr><strong>Total : 10,01 $</strong><p style="font-size:12px;margin-top:70px">Exemple de validation UI</p></div>');
  return page.locator('#ticket').screenshot();
}

test('Une ligne d’historique ouvre l’édition et le reçu reste dans le modal mobile', async ({ page }, testInfo) => {
  const png = await ticketImage(page);
  await login(page);
  await page.goto('/expenses');
  const row = page.locator('#expense-repas');
  await expect(row.locator('summary svg[lucideIcon="chevron-right"]')).toBeVisible();
  await row.locator('summary').click();
  const form = page.locator('app-expense-form');
  const mobile = (page.viewportSize()?.width ?? 0) < 1280;
  await expect(form.locator('section[aria-label="Modifier la dépense"]')).toBeVisible();
  await expect(form.locator(mobile ? '[name=mobileDescription]' : '[name=description]')).toHaveValue('Repas de recette');
  await expect(form.getByRole('navigation', { name: 'Modifier la dépense' })).toHaveCount(0);
  const receiptEntry = form.getByRole('button', { name: 'Ajouter un reçu' });
  const receiptBounds = await receiptEntry.boundingBox();
  expect(receiptBounds).toBeTruthy();
  if (mobile) expect(receiptBounds.y + receiptBounds.height).toBeLessThanOrEqual(page.viewportSize().height);
  if (process.env.PR_UI_CAPTURE_DIR && ['mobile', 'desktop'].includes(testInfo.project.name)) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `expense-edit-${testInfo.project.name}.png`), fullPage: !mobile });
  if (mobile) {
    await expect(form.getByRole('dialog', { name: 'Modifier la dépense' })).toBeVisible();
    await form.getByRole('button', { name: 'Modifier les participants' }).click();
    await expect(form.getByRole('heading', { name: 'Choisir les participants' })).toBeVisible();
    if (process.env.PR_UI_CAPTURE_DIR) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-edit-participants-mobile.png') });
    await form.getByRole('button', { name: 'Retour' }).click();
    await form.getByRole('button', { name: 'Changer la répartition' }).click();
    await expect(form.getByRole('heading', { name: 'Changer la répartition' })).toBeVisible();
    if (process.env.PR_UI_CAPTURE_DIR) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-edit-split-mobile.png') });
    await form.getByRole('button', { name: 'Retour' }).click();
    await form.getByRole('button', { name: /Ajouter un reçu|Voir ou modifier le reçu/ }).click();
    await expect(form.getByRole('heading', { name: 'Reçu de la dépense' })).toBeVisible();
    await expect(form.locator('[name=mobileDescription]')).toHaveCount(0);
    await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible();
    await expect(form.locator('input[capture]')).toHaveCount(0);
    await expect(form.getByRole('button', { name: 'Appareil photo' })).toHaveCount(0);
    await expect(form.locator('button').filter({ hasText: 'Photos et fichiers' })).toHaveCount(0);
    if (process.env.PR_UI_CAPTURE_DIR && testInfo.project.name === 'mobile') await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-edit-receipt-picker-mobile.png') });
    const chooserPromise = page.waitForEvent('filechooser');
    await form.getByRole('button', { name: /Ajouter un reçu|Remplacer le reçu/ }).click();
    const chooser = await chooserPromise;
    await chooser.setFiles({ name: 'ticket.png', mimeType: 'image/png', buffer: png });
    await expect(form.getByText('ticket.png')).toBeVisible();
    await expect(form.getByRole('img', { name: 'Aperçu du reçu avant envoi' })).toBeVisible();
    const receiptLayout = await form.getByRole('img', { name: 'Aperçu du reçu avant envoi' }).evaluate(image => {
      const panel = image.parentElement;
      return { imageHeight: image.getBoundingClientRect().height, panelHeight: panel.clientHeight, scrollHeight: panel.scrollHeight };
    });
    expect(receiptLayout.imageHeight).toBeGreaterThan(receiptLayout.panelHeight / 2);
    expect(receiptLayout.scrollHeight).toBeLessThanOrEqual(receiptLayout.panelHeight + 1);
    if (process.env.PR_UI_CAPTURE_DIR && testInfo.project.name === 'mobile') await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-edit-receipt-mobile.png') });
    await form.getByRole('button', { name: 'Retour' }).click();
    await expect(form.locator('[name=mobileDescription]')).toHaveValue('Repas de recette');
    await form.getByRole('button', { name: 'Voir ou modifier le reçu' }).click();
    await form.getByRole('button', { name: 'Supprimer le reçu' }).click();
    await expect(form.getByText('ticket.png')).toHaveCount(0);
  } else {
    await expect(form.getByRole('region', { name: 'Modifier la dépense' })).toBeVisible();
    await expect(form.getByRole('dialog')).toHaveCount(0);
    await form.getByRole('button', { name: 'Modifier les participants' }).click();
    await expect(form.getByRole('heading', { name: 'Choisir les participants' })).toBeVisible();
    await expect(form.locator('[name=description]')).toHaveCount(0);
    if (process.env.PR_UI_CAPTURE_DIR && testInfo.project.name === 'desktop') {
      await expect(form.getByText('Chargement du groupe et de la répartition…')).toHaveCount(0);
      await form.getByRole('region', { name: 'Modifier la dépense' }).screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-edit-participants-desktop.png') });
    }
    await form.getByRole('checkbox').last().uncheck();
    await form.getByRole('button', { name: 'Valider les participants' }).click();
    await expect(form.locator('[name=description]')).toHaveValue('Repas de recette');
    await expect(form.getByRole('region', { name: 'Participants' }).getByRole('listitem')).toHaveCount(1);
    await form.getByRole('button', { name: 'Modifier les participants' }).click();
    await form.getByRole('checkbox').last().check();
    await form.getByRole('button', { name: 'Valider les participants' }).click();
    await expect(form.getByRole('region', { name: 'Participants' }).getByRole('listitem')).toHaveCount(2);
    await form.getByRole('button', { name: 'Changer la répartition' }).click();
    await expect(form.getByRole('heading', { name: 'Changer la répartition' })).toBeVisible();
    await expect(form.locator('[name=description]')).toHaveCount(0);
    if (process.env.PR_UI_CAPTURE_DIR && testInfo.project.name === 'desktop') await form.getByRole('region', { name: 'Modifier la dépense' }).screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-edit-split-desktop.png') });
    await form.getByRole('button', { name: 'Retour' }).click();
    await expect(form.locator('[name=description]')).toHaveValue('Repas de recette');
    await form.getByRole('button', { name: 'Ajouter un reçu' }).click();
    await expect(form.getByRole('heading', { name: 'Reçu de la dépense' })).toBeVisible();
    await expect(form.locator('[name=description]')).toHaveCount(0);
    await form.locator('input[type=file]:not([capture])').setInputFiles({ name: 'ticket.png', mimeType: 'image/png', buffer: png });
    await expect(form.getByText('ticket.png')).toBeVisible();
    if (process.env.PR_UI_CAPTURE_DIR && testInfo.project.name === 'desktop') await form.getByRole('region', { name: 'Modifier la dépense' }).screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-edit-receipt-desktop.png') });
    await form.getByRole('button', { name: 'Supprimer le reçu' }).click();
    await expect(form.getByText('ticket.png')).toHaveCount(0);
  }
});

test('L’ajout desktop navigue dans la même colonne entre formulaire, participants, répartition et reçu', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await login(page);
  await page.goto('/expenses');
  const form = page.locator('app-expense-form');
  await expect(form.getByRole('region', { name: 'Nouvelle dépense' })).toBeVisible();
  await expect(form.locator('[name=description]')).toBeVisible();
  if (process.env.PR_UI_CAPTURE_DIR) await form.getByRole('region', { name: 'Nouvelle dépense' }).screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-add-desktop.png') });
  await form.getByRole('button', { name: 'Modifier les participants' }).click();
  await expect(form.getByRole('heading', { name: 'Choisir les participants' })).toBeVisible();
  await expect(form.locator('[name=description]')).toHaveCount(0);
  if (process.env.PR_UI_CAPTURE_DIR) await form.getByRole('region', { name: 'Nouvelle dépense' }).screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-add-participants-desktop.png') });
  await form.getByRole('button', { name: 'Valider les participants' }).click();
  await form.getByRole('button', { name: 'Changer la répartition' }).click();
  await expect(form.getByRole('heading', { name: 'Changer la répartition' })).toBeVisible();
  if (process.env.PR_UI_CAPTURE_DIR) await form.getByRole('region', { name: 'Nouvelle dépense' }).screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-add-split-desktop.png') });
  await form.getByRole('button', { name: 'Retour' }).click();
  await form.getByRole('button', { name: 'Ajouter un reçu' }).click();
  await expect(form.getByRole('heading', { name: 'Reçu de la dépense' })).toBeVisible();
  await expect(form.locator('[name=description]')).toHaveCount(0);
  if (process.env.PR_UI_CAPTURE_DIR) await form.getByRole('region', { name: 'Nouvelle dépense' }).screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-add-receipt-desktop.png') });
  await form.getByRole('button', { name: 'Retour' }).click();
  await expect(form.locator('[name=description]')).toBeVisible();
  await expect(form.getByRole('dialog')).toHaveCount(0);
});

test('Un reçu déjà enregistré apparaît dans l’étape dédiée', async ({ page }, testInfo) => {
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  expect(host).toBeTruthy();
  const root = `http://${host}/v1/projects/ourfinance-test/databases/(default)/documents/groups/famille`;
  const group = await (await fetch(root, { headers: { Authorization: 'Bearer owner' } })).json();
  const ownerId = group.fields.ownerId.stringValue;
  const receiptId = `exemple-${testInfo.project.name}`;
  const documentUrl = `${root}/expenses/repas/attachments/${receiptId}`;
  const ticket = await ticketImage(page);
  await page.route(/https:\/\/worker\.invalid\/groups\/famille\/expenses\/repas\/attachments\/exemple-.*/, route => route.fulfill({ status: 200, contentType: 'image/png', body: ticket }));
  const fields = { status: { stringValue: 'active' }, format: { stringValue: 'png' }, ownerId: { stringValue: ownerId } };
  const created = await fetch(documentUrl, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) });
  expect(created.ok).toBeTruthy();
  try {
    await login(page);
    await page.goto('/expenses');
    await page.locator('#expense-repas summary').click();
    const form = page.locator('app-expense-form');
    if ((page.viewportSize()?.width ?? 0) < 1280) {
      await expect(form.getByRole('button', { name: 'Voir ou modifier le reçu' })).toBeVisible();
      await form.getByRole('button', { name: 'Voir ou modifier le reçu' }).click();
      await expect(form.getByRole('heading', { name: 'Reçu de la dépense' })).toBeVisible();
    } else {
      await expect(form.getByRole('region', { name: 'Modifier la dépense' })).toBeVisible();
      await expect(form.getByRole('dialog')).toHaveCount(0);
      await form.getByRole('button', { name: 'Voir ou modifier le reçu' }).click();
      await expect(form.getByRole('heading', { name: 'Reçu de la dépense' })).toBeVisible();
    }
    await expect(form.getByRole('button', { name: 'Reçu 1' })).toBeVisible();
    await form.getByRole('button', { name: 'Reçu 1' }).click();
    await expect(form.getByRole('img', { name: 'Reçu de la dépense' })).toBeVisible();
    if (process.env.PR_UI_CAPTURE_DIR && testInfo.project.name === 'mobile') await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-existing-receipt-mobile.png') });
    if (process.env.PR_UI_CAPTURE_DIR && testInfo.project.name === 'desktop') await form.getByRole('region', { name: 'Modifier la dépense' }).screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-existing-receipt-desktop.png') });
    if ((page.viewportSize()?.width ?? 0) < 1280) {
      const receiptRow = form.getByRole('button', { name: 'Reçu 1' }).locator('..');
      await receiptRow.evaluate(row => {
        const touch = x => new Touch({ identifier: 1, target: row, clientX: x, clientY: 100 });
        row.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, changedTouches: [touch(180)] }));
        row.dispatchEvent(new TouchEvent('touchend', { bubbles: true, changedTouches: [touch(100)] }));
      });
    } else {
      await form.getByRole('button', { name: 'Supprimer le reçu' }).first().click();
    }
    await expect(form.getByRole('button', { name: 'Supprimer le reçu' })).toHaveCount(1);
    await expect(form.locator('button.bg-rose-600')).toBeVisible();
    if (process.env.PR_UI_CAPTURE_DIR && testInfo.project.name === 'mobile') await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-existing-receipt-delete-mobile.png') });
    if (process.env.PR_UI_CAPTURE_DIR && testInfo.project.name === 'desktop') await form.getByRole('region', { name: 'Modifier la dépense' }).screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'expense-existing-receipt-delete-desktop.png') });
  } finally {
    await fetch(documentUrl, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });
  }
});
