import { test, expect, login } from './fixtures.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

async function capture(page, name, testInfo) {
  if (!process.env.PR_UI_CAPTURE_DIR) return;
  await mkdir(process.env.PR_UI_CAPTURE_DIR, { recursive: true });
  await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `${name}-${testInfo.project.name}.png`), fullPage: !['quick-actions', 'create-group'].includes(name) });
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
  await expect(page.locator('.dashboard-page .dashboard-action:visible')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('link', { name: 'Créer un groupe' })).toBeHidden();
  await expect(open).toBeFocused();
  await open.click();
  await page.getByRole('link', { name: 'Créer un groupe' }).click();
  await expect(page).toHaveURL(/\/groups\?action=create/);
  await expect(page.locator('#group-name')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rejoindre par QR, code ou lien' })).toBeHidden();
  const createPanel = page.getByRole('dialog', { name: 'Créer un groupe' });
  await expect(createPanel).toBeVisible();
  const panelBounds = await createPanel.boundingBox();
  expect(panelBounds.y).toBeGreaterThan(0);
  expect(panelBounds.y + panelBounds.height).toBeLessThan(page.viewportSize().height);
  await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible();
  await capture(page, 'create-group', testInfo);
});

test('les cinq modes de répartition restent sur une ligne sur mobile', async ({ page }) => {
  test.skip(![320, 390].includes(page.viewportSize()?.width), 'Contrôle aux largeurs mobiles');
  await login(page);
  await page.goto('/expenses?group=famille&action=add');
  await page.getByRole('button', { name: 'Changer la répartition' }).click();
  const group = page.getByRole('group', { name: 'Méthode de répartition' });
  const buttons = group.getByRole('button');
  await expect(buttons).toHaveCount(5);
  expect(await buttons.evaluateAll(items => items.map(item => item.textContent.trim()))).toEqual(['Égal', '%', 'Montants', 'Parts', 'Ajustements']);
  const bounds = await buttons.evaluateAll(items => items.map(item => item.getBoundingClientRect().toJSON()));
  const container = await group.boundingBox();
  expect(bounds.every(box => Math.abs(box.y - bounds[0].y) < 1)).toBe(true);
  expect(bounds[0].x).toBeGreaterThanOrEqual(container.x);
  expect(bounds.at(-1).right).toBeLessThanOrEqual(container.x + container.width);
  expect(await buttons.evaluateAll(items => items.every(item => item.scrollWidth <= item.clientWidth))).toBe(true);
  await group.getByRole('button', { name: 'Montants exacts' }).click();
  await expect(group.getByRole('button', { name: 'Montants exacts' })).toHaveClass(/bg-pop-primary/);
  await group.getByRole('button', { name: 'Pourcentages' }).click();
  await expect(group.getByRole('button', { name: 'Pourcentages' })).toHaveClass(/bg-pop-primary/);
});

test('créer un groupe reste dans un panneau défilant au-dessus de la navigation', async ({ page }) => {
  test.skip(![320, 390].includes(page.viewportSize()?.width), 'Contrôle aux largeurs mobiles');
  await login(page);
  await page.goto('/groups?action=create');
  const panel = page.getByRole('dialog', { name: 'Créer un groupe' });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Créer un groupe' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible();
  const bounds = await panel.boundingBox();
  expect(bounds.y + bounds.height).toBeLessThan(page.viewportSize().height - 60);
  await panel.locator('textarea[name=groupDescription]').scrollIntoViewIfNeeded();
  await expect(panel.locator('textarea[name=groupDescription]')).toBeVisible();
  await panel.getByRole('button', { name: 'Fermer la fenêtre' }).click();
  await expect(panel).toBeHidden();
  await expect(page).toHaveURL(/\/groups$/);
});

test('rejoindre par le + propose le scan QR et le code sans démarrer la caméra', async ({ page }, testInfo) => {
  test.skip(![320, 390].includes(page.viewportSize()?.width), 'Contrôle de la navigation mobile à 320 et 390 px');
  await login(page);
  await page.getByRole('button', { name: 'Actions rapides' }).click();
  await page.getByRole('link', { name: 'Rejoindre un groupe' }).click();
  await expect(page).toHaveURL(/\/groups\?action=join/);
  const popup = page.getByRole('dialog', { name: 'Rejoindre un groupe' });
  await expect(popup).toBeVisible();
  await expect(popup.getByRole('button', { name: /Scanner un QR/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Scanner un QR d’invitation' })).toBeHidden();
  await expect(popup.locator('#groups-invite-link')).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible();
  await popup.getByRole('button', { name: /Scanner un QR/ }).click();
  await expect(page.getByRole('heading', { name: 'Scanner un QR d’invitation' })).toBeVisible();
  await popup.getByRole('button', { name: 'Retour aux choix' }).click();
  await expect(page.getByRole('heading', { name: 'Scanner un QR d’invitation' })).toBeHidden();
  const viewport = page.viewportSize();
  const bounds = await popup.boundingBox();
  expect(bounds.width).toBe(viewport.width);
  expect(bounds.y + bounds.height).toBeLessThan(viewport.height);
  const scan = await popup.getByRole('button', { name: /Scanner un QR/ }).boundingBox();
  const code = await popup.getByRole('button', { name: 'Rejoindre un groupe' }).boundingBox();
  expect(scan.y).toBeLessThan(code.y);
  expect(code.y + code.height).toBeLessThanOrEqual(viewport.height - 65);
  await capture(page, 'join-group', testInfo);
  await popup.getByRole('button', { name: 'Fermer la fenêtre' }).click();
  await expect(popup).toBeHidden();
  await expect(page).toHaveURL(/\/groups$/);
  await page.getByRole('button', { name: 'Actions rapides' }).click();
  await page.getByRole('link', { name: 'Rejoindre un groupe' }).click();
  await expect(popup).toBeVisible();
  await popup.locator('#groups-invite-link').fill('a3f91b');
  await popup.getByRole('button', { name: 'Rejoindre un groupe' }).click();
  await expect(page).toHaveURL(/\/join$/);
  expect(await page.evaluate(() => sessionStorage.getItem('ourfinance.pendingInvite'))).toBe('A3F91B');
  await expect(page.getByRole('button', { name: 'Créer un groupe' })).toBeHidden();
});

test('invitation mobile présente un QR et un code partagé de la même invitation', async ({ page }, testInfo) => {
  test.skip(!['petit-mobile', 'mobile', 'desktop'].includes(testInfo.project.name), 'Capture aux largeurs principales');
  const token = 'x'.repeat(43);
  await page.route('https://worker.invalid/**', async route => {
    const url = route.request().url();
    if (route.request().method() === 'POST' && url.endsWith('/qr-invitations')) {
      return route.fulfill({ json: { invitationId: 'fixture-invite', link: `http://127.0.0.1:4207/join#invite=${token}`, code: url.includes('/voyage/') ? 'B4C2D1' : 'A3F91B', expiresAt: '2099-12-06T12:00:00.000Z' } });
    }
    return route.fulfill({ json: { invitations: [], nextPageToken: null } });
  });
  await login(page);
  await page.goto('/groups?action=invite&group=famille');
  const popup = page.getByRole('dialog', { name: 'Inviter des membres' });
  await expect(popup).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Créer une invitation' })).toHaveCount(0);
  await expect(page.getByTestId('invitation-short-code')).toHaveText('A3F91B');
  await expect(page.locator('app-invite-qr-code')).toBeVisible();
  const qr = await page.locator('app-invite-qr-code qrcode').boundingBox();
  const code = await page.getByTestId('invitation-short-code').boundingBox();
  const panel = await popup.locator('app-qr-invitation-panel').boundingBox();
  expect(qr.x).toBeGreaterThanOrEqual(panel.x);
  expect(qr.x + qr.width).toBeLessThanOrEqual(panel.x + panel.width);
  expect(qr.x + qr.width).toBeLessThan(code.x);
  await expect(popup.getByRole('button', { name: 'Partager' })).toBeVisible();
  await expect(popup.getByRole('button', { name: 'Copier le lien' })).toHaveCount(0);
  await capture(page, 'invite-code', testInfo);
  await popup.getByRole('combobox', { name: 'Groupe' }).click();
  await popup.getByRole('option', { name: /Voyage recette/ }).click();
  await expect(page.getByTestId('invitation-short-code')).toHaveText('B4C2D1');
});

test('le + ouvre le remboursement et l’invitation du groupe actif', async ({ page }) => {
  test.skip(page.viewportSize()?.width !== 390, 'Contrôle de la navigation mobile à 390 px');
  await login(page);
  const open = page.getByRole('button', { name: 'Actions rapides' });
  await open.click();
  await page.getByRole('link', { name: 'Rembourser une dette' }).click();
  await expect(page).toHaveURL(/\/balances\?view=form/);
  await expect(page.locator('app-settlement-form')).toBeVisible();
  await page.getByRole('dialog', { name: 'Déclarer un remboursement' }).getByRole('button', { name: 'Fermer la fenêtre' }).click();
  await open.click();
  await page.getByRole('link', { name: 'Inviter des membres' }).click();
  await expect(page).toHaveURL(/\/groups\?action=invite&group=famille/);
  await expect(page.getByRole('dialog', { name: 'Inviter des membres' })).toBeVisible();
});

test('une invitation qui échoue dit ce qui bloque et quoi faire', async ({ page }, testInfo) => {
  test.skip(!['petit-mobile', 'mobile', 'desktop'].includes(testInfo.project.name), 'Largeurs principales');
  const link = `http://127.0.0.1:4207/join#invite=${'x'.repeat(43)}`;
  const expiresAt = '2099-12-06T12:00:00.000Z';
  let voyageAttempts = 0;
  await page.route('https://worker.invalid/groups/*/qr-invitations', route => {
    // Famille : ancien Worker, invitation créée sans code court.
    if (!route.request().url().includes('/voyage/')) return route.fulfill({ status: 201, json: { invitationId: 'fixture-old', link, expiresAt } });
    voyageAttempts++;
    if (voyageAttempts === 1) return route.fulfill({ status: 503, json: { error: 'firestore_unavailable' } });
    return route.fulfill({ status: 201, json: { invitationId: 'fixture-invite', link, code: 'A3F91B', expiresAt } });
  });
  await login(page);
  await page.goto('/groups?action=invite&group=famille');
  const popup = page.getByRole('dialog', { name: 'Inviter des membres' });
  const retry = popup.getByRole('button', { name: 'Réessayer' });
  await expect(popup.getByRole('alert')).toContainText('L’app est plus récente que son serveur');
  await expect(retry).toHaveCount(0);
  await capture(page, 'invite-server-outdated', testInfo);

  await popup.getByRole('combobox', { name: 'Groupe' }).click();
  await popup.getByRole('option', { name: /Voyage recette/ }).click();
  await expect(popup.getByRole('alert')).toContainText('Impossible de créer cette invitation. Réessayez dans quelques minutes.');
  await retry.click();
  await expect(page.getByTestId('invitation-short-code')).toHaveText('A3F91B');
  await expect(popup.getByRole('alert')).toHaveCount(0);
  await expect(retry).toHaveCount(0);
});

test('les panneaux mobiles touchent la barre du bas', async ({ page }, testInfo) => {
  test.skip(!['petit-mobile', 'mobile'].includes(testInfo.project.name), 'Panneaux collés au bas sur téléphone');
  await page.route('https://worker.invalid/**', route => route.fulfill({ json: { invitations: [], nextPageToken: null } }));
  await login(page);
  for (const [url, name, modal] of [
    ['/groups?action=invite&group=famille', 'Inviter des membres', true],
    ['/groups?action=create', 'Créer un groupe', true],
    ['/groups?action=join', 'Rejoindre un groupe', true],
    ['/balances?view=form', 'Déclarer un remboursement', true],
    ['/expenses?group=famille&action=add', 'Ajouter une dépense', false],
  ]) {
    await page.goto(url);
    const panel = page.getByRole('dialog', { name });
    await expect(panel, name).toBeVisible();
    const gap = await panel.evaluate(element => element.getBoundingClientRect().bottom - document.querySelector('[data-bottom-bar]').getBoundingClientRect().top);
    expect.soft(gap, `${name} : jour au-dessus de la barre`).toBeGreaterThanOrEqual(0);
    expect.soft(gap, `${name} : barre recouverte`).toBeLessThanOrEqual(2);
    if (!modal) continue;
    // Le voile s'arrête au même endroit : ni bande claire, ni barre assombrie.
    const shade = await panel.evaluate(element => {
      const inset = getComputedStyle(element, '::backdrop').clipPath.match(/[\d.]+px/g).map(Number.parseFloat);
      return document.querySelector('[data-bottom-bar]').getBoundingClientRect().height - inset[2];
    });
    expect.soft(shade, `${name} : voile`).toBeGreaterThanOrEqual(0);
    expect.soft(shade, `${name} : voile`).toBeLessThanOrEqual(2);
  }
});
