import { test, expect, login } from './fixtures.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

async function capture(page, name, testInfo) {
  if (!process.env.PR_UI_CAPTURE_DIR) return;
  await mkdir(process.env.PR_UI_CAPTURE_DIR, { recursive: true });
  await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `${name}-${testInfo.project.name}.png`), fullPage: true });
}

test('le menu + mobile donne accès aux actions sans doublons dans les pages', async ({ page }, testInfo) => {
  test.skip(page.viewportSize()?.width !== 390, 'Contrôle de la navigation mobile à 390 px');
  await login(page);
  const open = page.getByRole('button', { name: 'Actions rapides' });
  await open.click();
  for (const name of ['Ajouter une dépense', 'Créer un groupe', 'Rejoindre un groupe', 'Rembourser une dette', 'Inviter des membres']) {
    await expect(page.getByRole('link', { name })).toBeVisible();
  }
  await capture(page, 'quick-actions', testInfo);
  if (process.env.PR_UI_CAPTURE_DIR) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'quick-actions-mobile-viewport.png') });
  await expect(page.locator('.dashboard-page .dashboard-action:visible')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('link', { name: 'Créer un groupe' })).toBeHidden();
  await expect(open).toBeFocused();
  await open.click();
  await page.getByRole('link', { name: 'Créer un groupe' }).click();
  await expect(page).toHaveURL(/\/groups\?action=create/);
  await expect(page.locator('input[name=groupName]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rejoindre par QR, code ou lien' })).toBeHidden();
});

test('rejoindre par le + propose le scan QR et le lien de secours', async ({ page }, testInfo) => {
  test.skip(page.viewportSize()?.width !== 390, 'Contrôle de la navigation mobile à 390 px');
  await login(page);
  await page.getByRole('button', { name: 'Actions rapides' }).click();
  await page.getByRole('link', { name: 'Rejoindre un groupe' }).click();
  await expect(page).toHaveURL(/\/groups\?action=join/);
  await expect(page.getByRole('heading', { name: 'Scanner un QR d’invitation' })).toBeVisible();
  await expect(page.locator('#groups-invite-link')).toBeVisible();
  await capture(page, 'join-group', testInfo);
  await page.locator('#groups-invite-link').fill('a3f91b');
  await page.getByRole('button', { name: 'Rejoindre un groupe' }).last().click();
  await expect(page).toHaveURL(/\/join$/);
  expect(await page.evaluate(() => sessionStorage.getItem('ourfinance.pendingInvite'))).toBe('A3F91B');
  await expect(page.getByRole('button', { name: 'Créer un groupe' })).toBeHidden();
});

test('invitation mobile présente un QR et un code partagé de la même invitation', async ({ page }, testInfo) => {
  test.skip(!['petit-mobile', 'mobile', 'desktop'].includes(testInfo.project.name), 'Capture aux largeurs principales');
  const token = 'x'.repeat(43);
  const createdFor = [];
  await page.route('https://worker.invalid/**', async route => {
    const url = route.request().url();
    if (route.request().method() === 'POST' && url.endsWith('/qr-invitations')) {
      const groupId = url.includes('/voyage/') ? 'voyage' : 'famille';
      createdFor.push(groupId);
      return route.fulfill({ json: { invitationId: `fixture-${groupId}`, link: `http://127.0.0.1:4207/join#invite=${token}`, code: groupId === 'famille' ? 'A3F91B' : 'B4E82C', expiresAt: '2099-12-06T12:00:00.000Z' } });
    }
    return route.fulfill({ json: { invitations: [], nextPageToken: null } });
  });
  await login(page);
  await page.goto('/groups?action=invite&group=famille');
  const inviteDialog = page.getByRole('dialog', { name: 'Inviter des membres' });
  await expect(inviteDialog).toBeVisible();
  if (testInfo.project.name !== 'desktop') {
    const bounds = await inviteDialog.boundingBox();
    expect(bounds.x).toBe(0);
    expect(bounds.y).toBe(0);
    expect(bounds.width).toBe(page.viewportSize().width);
    expect(bounds.height).toBe(page.viewportSize().height);
  }
  await expect(page.locator('app-qr-invitation-panel')).toBeVisible();
  await expect(page.locator('app-qr-invitation-panel form button[type=submit]')).toHaveCount(0);
  await expect(page.getByTestId('invitation-short-code')).toHaveText('A3F91B');
  await expect(page.locator('app-invite-qr-code')).toBeVisible();
  const qr = await page.locator('app-invite-qr-code qrcode').boundingBox();
  const panel = await page.locator('app-qr-invitation-panel').boundingBox();
  expect(qr.x).toBeGreaterThanOrEqual(panel.x);
  expect(qr.x + qr.width).toBeLessThanOrEqual(panel.x + panel.width);
  await capture(page, 'invite-code', testInfo);
  if (process.env.PR_UI_CAPTURE_DIR && testInfo.project.name === 'mobile') await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'invite-code-mobile-viewport.png') });
  await page.locator('#qrGroup').click();
  await page.locator('app-qr-invitation-panel').getByRole('option', { name: /Voyage recette/ }).click();
  await expect(page.getByTestId('invitation-short-code')).toHaveText('B4E82C');
  await page.locator('#qrGroup').click();
  await page.locator('app-qr-invitation-panel').getByRole('option', { name: /Famille recette/ }).click();
  await expect(page.getByTestId('invitation-short-code')).toHaveText('A3F91B');
  expect(createdFor).toEqual(['famille', 'voyage']);
  if (testInfo.project.name !== 'desktop') {
    await inviteDialog.getByRole('button', { name: 'Fermer la fenêtre', exact: true }).click();
    await expect(inviteDialog).toBeHidden();
    const memberRow = page.locator('app-group-lifecycle-panel li').filter({ has: page.getByRole('button', { name: 'Révoquer' }) });
    const label = await memberRow.locator('strong').boundingBox();
    const revoke = await memberRow.getByRole('button', { name: 'Révoquer' }).boundingBox();
    expect(label.width).toBeGreaterThanOrEqual(100);
    expect(revoke.x).toBeGreaterThan(label.x + label.width);
    if (process.env.PR_UI_CAPTURE_DIR) {
      await page.evaluate(() => window.scrollBy(0, 450));
      await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `group-members-${testInfo.project.name}-viewport.png`) });
      await page.locator('app-group-lifecycle-panel').screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `group-members-${testInfo.project.name}-card.png`) });
    }
  }
});

test('le + ouvre le remboursement et l’invitation du groupe actif', async ({ page }, testInfo) => {
  test.skip(page.viewportSize()?.width !== 390, 'Contrôle de la navigation mobile à 390 px');
  await login(page);
  const open = page.getByRole('button', { name: 'Actions rapides' });
  await open.click();
  await page.getByRole('link', { name: 'Rembourser une dette' }).click();
  await expect(page).toHaveURL(/\/balances\?view=form/);
  await expect(page.locator('app-settlement-form')).toBeVisible();
  await open.click();
  await page.getByRole('link', { name: 'Inviter des membres' }).click();
  await expect(page).toHaveURL(/\/groups\?action=invite&group=famille/);
  await expect(page.getByRole('tab', { name: 'Membres' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('dialog', { name: 'Inviter des membres' })).toBeVisible();
  await expect(page.locator('app-qr-invitation-panel')).toBeVisible();
  await capture(page, 'invite-fullscreen', testInfo);
});
