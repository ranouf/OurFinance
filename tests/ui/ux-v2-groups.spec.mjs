import { test, expect, login } from './fixtures.mjs';
import { email, password, projectId } from './seed.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

test.use({ video: 'on' });

async function selectGroup(page, name) {
  await page.locator('#header-group').click();
  await page.locator('#header-group-listbox').getByRole('option', { name: new RegExp(name) }).click();
  await expect(page.locator('#group-detail')).toContainText(name);
}

async function selectGroupSection(page, name) {
  if (page.viewportSize().width >= 1024) await page.locator('app-ui-section-navigation').getByRole('button', { name }).click();
  else await page.getByRole('tab', { name }).click();
}

test('G1-QA04 · la fiche du groupe reste dans la fenêtre', async ({ page }, testInfo) => {
  test.skip(!['petit-mobile', 'mobile', 'desktop'].includes(testInfo.project.name));
  const address = `group-width-${crypto.randomUUID()}@example.invalid`;
  const authUrl = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
  const signUp = await fetch(`${authUrl}/accounts:signUp?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: address, password, returnSecureToken: true }),
  });
  expect(signUp.ok).toBe(true);
  const { localId } = await signUp.json();
  const verified = await fetch(`${authUrl}/accounts:update?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ localId, emailVerified: true }),
  });
  expect(verified.ok).toBe(true);
  const groupId = `group-width-${crypto.randomUUID()}`;
  const groupName = 'Famille validation 264';
  const root = `http://${process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'}/v1/projects/${projectId}/databases/(default)/documents`;
  const patch = async (path, fields) => {
    const response = await fetch(`${root}/${path}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ fields }),
    });
    expect(response.ok).toBe(true);
  };
  await patch(`groups/${groupId}`, { name: { stringValue: groupName }, currencyCode: { stringValue: 'CAD' }, ownerId: { stringValue: localId }, status: { stringValue: 'active' } });
  await patch(`groups/${groupId}/members/${localId}`, { role: { stringValue: 'owner' }, status: { stringValue: 'active' } });
  await patch(`users/${localId}/groupMemberships/${groupId}`, { groupId: { stringValue: groupId }, status: { stringValue: 'active' } });
  await page.addInitScript(() => Object.defineProperty(navigator, 'languages', { get: () => ['ja-JP'] }));
  await login(page, address, groupName);
  await page.goto('/groups');
  await expect(page.locator('#group-detail')).toContainText(groupName);
  await page.screenshot({ path: testInfo.outputPath('groups-viewport-width.png'), fullPage: true });
  if (process.env.PR_UI_CAPTURE_DIR) {
    await mkdir(process.env.PR_UI_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `groups-viewport-width-${testInfo.project.name}.png`), fullPage: true });
  }
  const width = await page.evaluate(() => ({ document: document.documentElement.scrollWidth, viewport: innerWidth }));
  expect(width.document).toBeLessThanOrEqual(width.viewport + 1);
});

test('G1 · une icône et une couleur choisies peuvent être effacées', async ({ page }, testInfo) => {
  const address = `metadata-${crypto.randomUUID()}@example.invalid`;
  const authUrl = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
  const auth = await fetch(`${authUrl}/accounts:signUp?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: address, password, returnSecureToken: true }),
  });
  expect(auth.ok).toBe(true);
  const { localId } = await auth.json();
  const verified = await fetch(`${authUrl}/accounts:update?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ localId, emailVerified: true }),
  });
  expect(verified.ok).toBe(true);
  const groupId = `metadata-${crypto.randomUUID()}`;
  const groupName = `Métadonnées ${groupId.slice(-8)}`;
  const root = `http://${process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'}/v1/projects/ourfinance-test/databases/(default)/documents`;
  const patch = async (path, fields) => {
    const response = await fetch(`${root}/${path}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ fields }) });
    expect(response.ok).toBe(true);
  };
  await patch(`groups/${groupId}`, { name: { stringValue: groupName }, currencyCode: { stringValue: 'CAD' },
    ownerId: { stringValue: localId }, status: { stringValue: 'active' }, iconId: { stringValue: 'home' }, color: { stringValue: 'violet' } });
  await patch(`groups/${groupId}/members/${localId}`, { role: { stringValue: 'owner' }, status: { stringValue: 'active' } });
  await patch(`users/${localId}/groupMemberships/${groupId}`, { groupId: { stringValue: groupId }, status: { stringValue: 'active' } });
  const updates = [];
  await page.route(`https://worker.invalid/groups/${groupId}/metadata`, async route => {
    updates.push(route.request().postDataJSON());
    const cleared = await fetch(`${root}/groups/${groupId}?updateMask.fieldPaths=iconId&updateMask.fieldPaths=color`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ fields: {} }),
    });
    expect(cleared.ok).toBe(true);
    await route.fulfill({ status: 204 });
  });
  await login(page, address, groupName);
  await page.goto('/groups');
  await selectGroup(page, groupName);
  await selectGroupSection(page, 'Paramètres');
  if (page.viewportSize().width < 1024) await page.getByRole('button', { name: 'Personnaliser le groupe' }).click();
  await page.locator('#metadata-icon').evaluate(element => element.scrollIntoView({ block: 'center' }));
  await page.locator('#metadata-icon').click();
  const clearIcon = page.locator('#metadata-icon-listbox').getByRole('option', { name: 'Aucun' });
  await clearIcon.scrollIntoViewIfNeeded();
  await expect(clearIcon).toBeInViewport();
  // La liste reste collée à son champ et s'arrête avant la barre du bas.
  const iconField = await page.locator('#metadata-icon').boundingBox();
  const iconPanel = await page.locator('#metadata-icon ~ [data-dropdown-panel]').boundingBox();
  const underField = iconPanel.y - (iconField.y + iconField.height);
  const overField = iconField.y - (iconPanel.y + iconPanel.height);
  expect(Math.max(underField, overField)).toBeGreaterThanOrEqual(4);
  expect(Math.max(underField, overField)).toBeLessThanOrEqual(12);
  if (page.viewportSize().width < 1024) {
    const bar = await page.locator('nav[data-bottom-bar]').boundingBox();
    expect(iconPanel.y + iconPanel.height).toBeLessThanOrEqual(bar.y);
  }
  if (process.env.PR_UI_CAPTURE_DIR) {
    await mkdir(process.env.PR_UI_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `groups-metadata-icon-${testInfo.project.name}.png`) });
  }
  if (testInfo.project.name === 'mobile') {
    await page.setViewportSize({ width: 390, height: 360 });
    const lastIcon = page.locator('#metadata-icon-listbox').getByRole('option').last();
    await lastIcon.scrollIntoViewIfNeeded();
    await expect(lastIcon).toBeInViewport();
    await page.setViewportSize({ width: 390, height: 844 });
  }
  await page.locator('#metadata-icon').press('ArrowUp');
  await page.locator('#metadata-icon').press('ArrowUp');
  await page.locator('#metadata-icon').press('Enter');
  await expect(page.locator('#metadata-icon')).toContainText('Aucun');
  await page.locator('#metadata-color').evaluate(element => element.scrollIntoView({ block: 'center' }));
  await page.locator('#metadata-color').click();
  await expect(page.locator('#metadata-color-listbox').getByRole('option', { name: 'Aucun' })).toBeInViewport();
  if (process.env.PR_UI_CAPTURE_DIR) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `groups-metadata-color-${testInfo.project.name}.png`) });
  await page.locator('#metadata-color-listbox').getByRole('option', { name: 'Aucun' }).click();
  const saved = page.waitForResponse(response => response.url() === `https://worker.invalid/groups/${groupId}/metadata` && response.request().method() === 'PATCH');
  await page.locator('app-group-metadata-panel').getByRole('button', { name: /Enregistrer/ }).click();
  await saved;
  await expect.poll(() => updates.length).toBe(1);
  expect(updates[0]).toMatchObject({ iconId: null, color: null });
  const stored = await fetch(`${root}/groups/${groupId}`, { headers: { Authorization: 'Bearer owner' } });
  expect(stored.ok).toBe(true);
  const document = await stored.json();
  expect(document.fields.iconId).toBeUndefined();
  expect(document.fields.color).toBeUndefined();
  await page.reload();
  await selectGroup(page, groupName);
  await selectGroupSection(page, 'Paramètres');
  if (page.viewportSize().width < 1024) {
    await page.getByRole('navigation', { name: 'Paramètres' }).getByRole('button', { name: 'Personnaliser le groupe' }).click();
  }
  await expect(page.locator('app-group-metadata-panel')).toBeVisible();
  await expect(page.locator('#metadata-icon')).toContainText('Aucun');
  await expect(page.locator('#metadata-color')).toContainText('Aucun');
});

test('G1-ACTIVITY · l’activité suit le groupe choisi sans bouton Actualiser', async ({ page }, testInfo) => {
  const auth = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  expect(auth.ok).toBe(true);
  const { localId } = await auth.json();
  const root = `http://${process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'}/v1/projects/ourfinance-test/databases/(default)/documents`;
  const events = [['famille', 'expense_created'], ['voyage', 'settlement_recorded']];
  await Promise.all(events.map(async ([group, action]) => {
    const response = await fetch(`${root}/groups/${group}/activity/review-${crypto.randomUUID()}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ fields: { actorId: { stringValue: localId }, action: { stringValue: action },
        at: { timestampValue: new Date().toISOString() } } }),
    });
    expect(response.ok).toBe(true);
  }));
  await login(page);
  await page.goto('/groups');
  await selectGroup(page, 'Famille recette');
  const activity = page.locator('app-activity-history');
  await expect(activity).toContainText('Dépense créée');
  await expect(activity.getByRole('button', { name: 'Actualiser' })).toHaveCount(0);
  await selectGroup(page, 'Voyage recette');
  await expect(activity).toContainText('Remboursement déclaré');
  await expect(activity.getByRole('button', { name: 'Actualiser' })).toHaveCount(0);
  if (process.env.PR_UI_CAPTURE_DIR) {
    await mkdir(process.env.PR_UI_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `groups-activity-${testInfo.project.name}.png`), fullPage: true });
  }
});

test('P1 · activité au fuseau du profil même si le navigateur est en UTC', async ({ page }, testInfo) => {
  const address = `timezone-${crypto.randomUUID()}@example.invalid`;
  const authUrl = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
  const auth = await fetch(`${authUrl}/accounts:signUp?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: address, password, returnSecureToken: true }),
  });
  expect(auth.ok).toBe(true);
  const { localId } = await auth.json();
  const verified = await fetch(`${authUrl}/accounts:update?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ localId, emailVerified: true }),
  });
  expect(verified.ok).toBe(true);
  const groupId = `timezone-${crypto.randomUUID()}`;
  const groupName = `Fuseau ${groupId.slice(-8)}`;
  const root = `http://${process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'}/v1/projects/ourfinance-test/databases/(default)/documents`;
  const patch = async (path, fields) => {
    const response = await fetch(`${root}/${path}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ fields }),
    });
    expect(response.ok).toBe(true);
  };
  await patch(`users/${localId}`, { displayName: { stringValue: 'Camille' },
    preferredLanguage: { stringValue: 'fr' }, timeZone: { stringValue: 'America/Toronto' } });
  await patch(`groups/${groupId}`, { name: { stringValue: groupName }, currencyCode: { stringValue: 'CAD' },
    ownerId: { stringValue: localId }, status: { stringValue: 'active' } });
  await patch(`groups/${groupId}/members/${localId}`, { role: { stringValue: 'owner' }, status: { stringValue: 'active' } });
  await patch(`users/${localId}/groupMemberships/${groupId}`, { groupId: { stringValue: groupId }, status: { stringValue: 'active' } });
  await patch(`groups/${groupId}/activity/${crypto.randomUUID()}`, { actorId: { stringValue: localId },
    action: { stringValue: 'expense_created' }, at: { timestampValue: '2026-12-04T16:04:00.000Z' } });
  await login(page, address, groupName);
  await page.goto('/groups');
  await selectGroup(page, groupName);
  const activity = page.locator('app-activity-history');
  await expect(activity).toContainText('Dépense créée');
  await expect(activity).toContainText('11 h 04');
  await expect(activity).not.toContainText('16 h 04');
  if (process.env.PR_UI_CAPTURE_DIR && ['mobile', 'desktop'].includes(testInfo.project.name)) {
    await mkdir(process.env.PR_UI_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `profile-timezone-${testInfo.project.name}.png`), fullPage: true });
  }
});

test('G1 · la fiche du groupe actif s’ouvre directement et conserve la sélection globale', async ({ page }, testInfo) => {
  await login(page);
  await page.goto('/groups');
  if (page.viewportSize().width >= 1024) await expect(page.getByRole('heading', { name: 'Mes groupes', exact: true })).toBeVisible();
  else await expect(page.locator('#group-detail')).toContainText('Famille recette');
  const art = page.locator('picture img[src*="groups-welcome"]');
  if (page.viewportSize().width >= 1024) await expect(art).toBeVisible();
  else await expect(art).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await expect(page.locator('#header-group')).toContainText('Famille recette');
  await expect(page.locator('#header-group')).toContainText('($');
  await expect(page.locator('#header-group img[src="/flags/ca.svg"]')).toBeVisible();
  await expect(page.locator('#group-detail')).toBeVisible();
  await expect(page.locator('#group-detail h2').first()).toContainText('Famille recette');
  await expect(page.locator('#group-detail h2 img[src="/flags/ca.svg"]')).toBeVisible();
  if (page.viewportSize().width >= 1280) {
    await expect(page.locator('app-ui-metric-card').filter({ visible: true })).toHaveCount(3);
    const banner = await page.locator('app-ui-banner').boundingBox();
    const metrics = await page.locator('app-ui-metric-card').filter({ visible: true }).first().boundingBox();
    expect(metrics.y - (banner.y + banner.height)).toBeGreaterThanOrEqual(16);
    await expect(page.locator('app-ui-section-navigation').getByRole('button', { name: 'Créer un groupe' })).toHaveCount(0);
    const title = await page.locator('#group-detail h2').first().boundingBox();
    const activity = await page.getByRole('heading', { name: 'Activité du groupe' }).boundingBox();
    expect(activity.y - (title.y + title.height)).toBeGreaterThanOrEqual(35);
  }
  if (page.viewportSize().width >= 1024) await expect(page.locator('app-ui-section-navigation')).toBeVisible();
  else await expect(page.locator('app-ui-group-card').filter({ hasText: 'Famille recette' }).first()).toBeHidden();
  if (process.env.GROUPS_BANNER_CAPTURE_DIR) {
    await expect(page.locator('#group-detail')).not.toContainText('…', { timeout: 15000 });
    await page.locator('img').evaluateAll(images => Promise.all(images.map(image => image.decode().catch(() => undefined))));
    await mkdir(process.env.GROUPS_BANNER_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.GROUPS_BANNER_CAPTURE_DIR, `groups-${testInfo.project.name}.png`) });
  }
  if (page.viewportSize().width >= 1024) {
    const nav = page.locator('app-ui-section-navigation');
    await nav.getByRole('button', { name: 'Membres' }).click();
    await expect(nav.getByRole('button', { name: 'Membres' })).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('region', { name: 'Membres et accès' })).toBeVisible();
  } else {
    await expect(page.locator('#group-detail [role="group"]').filter({ has: page.getByRole('button', { name: 'Membres' }) })).toBeVisible();
    await expect(page.getByRole('tab', { name: 'Aperçu' })).toBeVisible();
    await page.getByRole('tab', { name: 'Aperçu' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Membres' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name: 'Membres' })).toBeFocused();
    await expect(page.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'group-tab-members');
  }
  if (page.viewportSize().width < 1024) {
    await expect(page.locator('header .pop-group-picker')).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Rechercher' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Mes groupes' })).toBeVisible();
  }
  await page.reload();
  if (page.viewportSize().width >= 1024) await expect(page.locator('app-ui-section-navigation')).toBeVisible();
  else await expect(page.locator('#group-detail')).toBeVisible();
});

test('G1 · les quatre sections du groupe sont visibles sans cartes imbriquées', async ({ page }, testInfo) => {
  const auth = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  expect(auth.ok).toBe(true);
  const { localId } = await auth.json();
  const root = `http://${process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'}/v1/projects/${projectId}/databases/(default)/documents`;
  const activities = ['expense_created', 'expense_updated', 'settlement_recorded', 'category_created', 'comment_created', 'import_created']
    .map((action, index) => ({ action, id: `overview-${crypto.randomUUID()}`, at: new Date(Date.now() + 60000 - index * 1000).toISOString(),
      expenseId: ['expense_created', 'expense_updated', 'comment_created'].includes(action) ? 'repas' : undefined,
      settlementId: action === 'settlement_recorded' ? 'fixture-settlement' : undefined,
      categoryId: action === 'category_created' ? 'custom_fixture' : undefined }));
  const category = await fetch(`${root}/groups/famille/categories/custom_fixture`, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({ fields: { name: { stringValue: 'Catégorie vérifiée' }, iconId: { stringValue: 'pin' },
      color: { stringValue: 'teal' }, status: { stringValue: 'active' } } }),
  });
  expect(category.ok).toBe(true);
  for (const activity of activities) {
    const response = await fetch(`${root}/groups/famille/activity/${activity.id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ fields: { actorId: { stringValue: localId }, action: { stringValue: activity.action }, at: { timestampValue: activity.at },
        ...(activity.expenseId ? { expenseId: { stringValue: activity.expenseId } } : {}),
        ...(activity.settlementId ? { settlementId: { stringValue: activity.settlementId } } : {}),
        ...(activity.categoryId ? { categoryId: { stringValue: activity.categoryId } } : {}) } }),
    });
    expect(response.ok).toBe(true);
  }
  try {
    await login(page);
    await page.goto('/groups');
    if (page.viewportSize().width < 1024) await selectGroup(page, 'Famille recette');
    const detail = page.locator('#group-detail');
    if (page.viewportSize().width < 1024) {
      const tabLocator = detail.locator('app-ui-tabs').first().getByRole('tab');
      await expect(tabLocator).toHaveCount(4);
      const groupTabs = await tabLocator.all();
      expect(groupTabs).toHaveLength(4);
      const positions = await tabLocator.evaluateAll(tabs => tabs.map(tab => tab.getBoundingClientRect().top));
      expect(Math.max(...positions) - Math.min(...positions)).toBeLessThan(2);
      const underline = detail.locator('app-ui-tabs').first().locator('span[aria-hidden="true"]');
      expect(await underline.evaluate(element => getComputedStyle(element).transitionDuration)).not.toBe('0s');
      await selectGroupSection(page, 'Membres');
      await expect(tabLocator.nth(1)).toHaveAttribute('aria-selected', 'true');
      await expect(underline).toHaveAttribute('style', /translateX\(100%\)/);
    }
    if (page.viewportSize().width < 1024) {
      // Les onglets ne bougent pas, et le contenu commence toujours à la même distance sous eux.
      const starts = [];
      for (const name of ['Aperçu', 'Membres', 'Catégories', 'Paramètres']) {
        await selectGroupSection(page, name);
        await expect(detail.locator('#group-panel').locator('h2, app-ui-metric-card').filter({ visible: true }).first()).toBeVisible();
        starts.push(await detail.evaluate(section => {
          const top = section.getBoundingClientRect().top;
          const tabs = section.querySelector('[role="tablist"]').getBoundingClientRect();
          const starts = [...section.querySelectorAll('#group-panel :is(h2, app-ui-metric-card > *)')]
            .filter(element => element.offsetHeight).map(element => element.getBoundingClientRect().top);
          return { tabs: tabs.top - top, gap: Math.min(...starts) - tabs.bottom };
        }));
      }
      expect(Math.max(...starts.map(item => item.tabs)) - Math.min(...starts.map(item => item.tabs))).toBeLessThan(2);
      expect(Math.max(...starts.map(item => item.gap)) - Math.min(...starts.map(item => item.gap))).toBeLessThan(2);
    }
    for (const [name, id, content] of [
      ['Aperçu', 'overview', 'app-activity-history'],
      ['Membres', 'members', 'app-group-lifecycle-panel'],
      ['Catégories', 'categories', 'app-category-manager'],
      ['Paramètres', 'settings', 'app-group-metadata-panel'],
    ]) {
      await selectGroupSection(page, name);
      if (process.env.PR_UI_CAPTURE_DIR) await page.waitForTimeout(350);
      if (id !== 'settings' || page.viewportSize().width >= 1024) await expect(detail.locator(content)).toBeVisible();
      if (id === 'overview') {
        await expect(detail.getByRole('link', { name: 'Dépenses', exact: true })).toHaveCount(0);
        await expect(detail.getByRole('link', { name: 'Équilibrer les comptes' })).toHaveCount(0);
        await expect(detail.locator('app-activity-history li')).toHaveCount(5);
        const activity = detail.locator('app-activity-history');
        await expect(activity.locator('app-ui-activity-item')).toHaveCount(5);
        await expect(activity.locator('app-ui-activity-item a svg[lucideIcon="chevron-right"]')).toHaveCount(5);
        await expect(activity.locator('app-ui-activity-item:not(:has(a)) svg[lucideIcon="chevron-right"]')).toHaveCount(0);
        const title = activity.getByRole('heading', { name: 'Activité du groupe' });
        const viewAll = activity.getByRole('button', { name: /Tout voir/ });
        await expect(viewAll).toBeVisible();
        const titleBox = await title.boundingBox();
        const viewAllBox = await viewAll.boundingBox();
        expect(viewAllBox.x).toBeGreaterThan(titleBox.x + titleBox.width);
        expect(Math.abs((viewAllBox.y + viewAllBox.height / 2) - (titleBox.y + titleBox.height / 2))).toBeLessThan(12);
      }
      if (id === 'members') {
        await expect(detail.locator('app-group-lifecycle-panel app-ui-list-item').first()).toBeVisible();
        await expect(detail.locator('app-group-lifecycle-panel app-ui-list-item').first()).toContainText('Propriétaire');
        await expect(detail.getByRole('button', { name: 'Archiver le groupe' })).toHaveCount(0);
        const headingBox = await detail.getByRole('heading', { name: 'Membres et accès' }).boundingBox();
        const inviteBox = await detail.getByRole('button', { name: 'Inviter des membres' }).boundingBox();
        expect(inviteBox.x).toBeGreaterThan(headingBox.x + headingBox.width);
        expect(Math.abs((inviteBox.y + inviteBox.height / 2) - (headingBox.y + headingBox.height / 2))).toBeLessThan(12);
      }
      if (id === 'settings') {
        if (page.viewportSize().width < 1024) {
          const menu = detail.getByRole('navigation', { name: 'Paramètres' });
          await expect(menu.getByRole('button')).toHaveCount(3);
          await expect(detail.locator('app-group-metadata-panel')).toHaveCount(0);
          if (process.env.PR_UI_CAPTURE_DIR) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'groups-settings-menu-mobile.png'), fullPage: true });
          for (const [name, section, content] of [
            ['Personnaliser le groupe', 'customize', 'app-group-metadata-panel'],
            ['Modifier la devise du groupe', 'currency', 'app-group-currency-panel'],
            ['Archivage', 'archive', 'app-group-lifecycle-panel'],
          ]) {
            await menu.getByRole('button', { name: new RegExp(name) }).click();
            const sectionContent = section === 'currency'
              ? detail.locator(content).or(detail.getByRole('status').filter({ hasText: /devise|currency/i }))
              : detail.locator(content);
            await expect(sectionContent.first()).toBeVisible();
            if (section === 'archive' && page.viewportSize().width < 640) {
              const archiveButton = await detail.getByRole('button', { name: 'Archiver le groupe' }).boundingBox();
              const archivePanel = await detail.locator('app-group-lifecycle-panel').boundingBox();
              expect(archiveButton.width).toBeGreaterThan(archivePanel.width - 8);
            }
            await expect(menu).toHaveCount(0);
            if (process.env.PR_UI_CAPTURE_DIR) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `groups-settings-${section}-mobile.png`), fullPage: true });
            // Chaque écran a une sortie visible vers le début de Paramètres, sans rien envoyer.
            const exit = detail.getByRole('button', { name: /^(Annuler|← Paramètres)$/ });
            if (section === 'customize') await detail.locator('#metadata-name').fill('Nom non enregistré');
            await exit.click();
            await expect(menu).toBeVisible();
            await expect(detail.getByRole('tab', { name: 'Paramètres' })).toHaveAttribute('aria-selected', 'true');
            await expect(detail.locator('h2').first()).not.toContainText('Nom non enregistré');
            if (section === 'customize') {
              await menu.getByRole('button', { name: new RegExp(name) }).click();
              await expect(detail.locator('#metadata-name')).not.toHaveValue('Nom non enregistré');
              await exit.click();
            }
            if (section === 'archive') {
              await menu.getByRole('button', { name: new RegExp(name) }).click();
              await detail.getByRole('button', { name: 'Archiver le groupe' }).click();
              await exit.click();
              await expect(detail.getByRole('tab', { name: 'Paramètres' })).toBeVisible();
            }
            await expect(menu).toBeVisible();
          }
        } else {
          const settingsTabs = detail.locator('app-ui-tabs').getByRole('tab');
          await expect(settingsTabs).toHaveCount(3);
          const positions = await settingsTabs.evaluateAll(tabs => tabs.map(tab => tab.getBoundingClientRect().top));
          expect(Math.max(...positions) - Math.min(...positions)).toBeLessThan(2);
          for (const [name, section, content] of [
            ['Personnaliser', 'customize', 'app-group-metadata-panel'],
            ['Devise', 'currency', 'app-group-currency-panel'],
            ['Archivage', 'archive', 'app-group-lifecycle-panel'],
          ]) {
            await settingsTabs.filter({ hasText: name }).click();
            if (process.env.PR_UI_CAPTURE_DIR) await page.waitForTimeout(350);
            const sectionContent = section === 'currency'
              ? detail.locator(content).or(detail.getByRole('status').filter({ hasText: /devise|currency/i }))
              : detail.locator(content);
            await expect(sectionContent.first()).toBeVisible();
            if (process.env.PR_UI_CAPTURE_DIR) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `groups-settings-${section}-desktop.png`), fullPage: true });
          }
          await expect(detail.getByRole('button', { name: 'Archiver le groupe' })).toBeVisible();
          await detail.getByRole('button', { name: 'Annuler', exact: true }).click();
          await expect(settingsTabs.first()).toHaveAttribute('aria-selected', 'true');
          await expect(detail.locator('app-group-metadata-panel')).toBeVisible();
          await detail.locator('#metadata-name').fill('Nom non enregistré');
          await detail.getByRole('button', { name: 'Annuler', exact: true }).click();
          await expect(detail.locator('#metadata-name')).not.toHaveValue('Nom non enregistré');
        }
      }
      if (process.env.PR_UI_CAPTURE_DIR) {
        await mkdir(process.env.PR_UI_CAPTURE_DIR, { recursive: true });
        await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `groups-${id}-${testInfo.project.name}-nav-v4.png`), fullPage: true });
      }
    }
    await selectGroupSection(page, 'Aperçu');
    if (!(await detail.locator('app-activity-history').getByRole('link', { name: /Catégorie créée/ }).count())) {
      await detail.locator('app-activity-history').getByRole('button', { name: /Tout voir/ }).click();
    }
    await detail.locator('app-activity-history').getByRole('link', { name: /Catégorie créée/ }).first().click();
    await expect(page).toHaveURL(/\/groups\?.*tab=categories.*category=custom_fixture/);
    await expect(detail.locator('app-category-manager #managed-category')).toContainText('Catégorie vérifiée');
    await expect(detail.locator('app-category-manager input[name="categoryName"]')).toHaveValue('Catégorie vérifiée');
    await selectGroupSection(page, 'Aperçu');
    if (await detail.locator('app-activity-history').getByRole('button', { name: /Tout voir/ }).count()) {
      await detail.locator('app-activity-history').getByRole('button', { name: /Tout voir/ }).click();
    }
    await expect.poll(() => detail.locator('app-activity-history li').count()).toBeGreaterThanOrEqual(5);
    await detail.locator('app-activity-history').getByRole('link', { name: /Dépense créée/ }).first().click();
    await expect(page).toHaveURL(/\/expenses\?.*expense=repas/);
    await expect(page.locator('#expense-repas details')).toHaveAttribute('open', '');
    await page.goto('/groups?group=famille&view=detail&tab=categories&category=custom_fixture');
    await expect(detail.locator('app-category-manager')).toBeVisible();
    await page.goto('/balances?group=famille&settlement=fixture-settlement#settlement-fixture-settlement');
    await expect(page.locator('app-settlement-history')).toBeVisible();
    if (page.viewportSize().width >= 1024) {
      await page.goto('/dashboard');
      await expect(page.locator('app-group-overview app-ui-activity-item').first()).toBeVisible();
      await expect(page.locator('app-group-overview app-ui-activity-item').first().locator('svg[lucideIcon="chevron-right"]')).toBeVisible();
      await page.locator('app-group-overview app-ui-activity-item').first().getByRole('link', { name: /Dépense créée/ }).click();
      await expect(page).toHaveURL(/\/expenses\?.*expense=repas/);
      await expect(page.locator('#expense-repas details')).toHaveAttribute('open', '');
    }
  } finally {
    for (const activity of activities) await fetch(`${root}/groups/famille/activity/${activity.id}`, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });
  }
});

test('G1 · créer un groupe reste un parcours distinct de la consultation', async ({ page }) => {
  await login(page);
  await page.goto('/groups');
  await expect(page.locator('#group-name')).toBeHidden();
  if (page.viewportSize().width >= 1024) {
    await expect(page.getByRole('button', { name: 'Créer un groupe' }).filter({ visible: true }).first()).toBeVisible();
    await expect(page.locator('app-ui-banner').getByRole('button')).toHaveCount(0);
  }
  if (page.viewportSize().width < 1024) {
    await page.getByRole('button', { name: 'Actions rapides' }).click();
    await page.getByRole('link', { name: 'Créer un groupe' }).click();
  } else await page.getByRole('button', { name: 'Créer un groupe' }).filter({ visible: true }).first().click();
  await expect(page.locator('#group-name')).toBeVisible();
  await expect(page.getByText('La devise sera verrouillée après la première opération.')).toBeVisible();
});

test('G1 · les actions du groupe ouvrent leurs modals sur desktop', async ({ page }) => {
  test.skip(page.viewportSize().width < 1024, 'Parcours desktop');
  const token = 'x'.repeat(43);
  await page.route('https://worker.invalid/groups/famille/qr-invitations', route => route.fulfill({ json: { invitationId: 'fixture-invite', link: `http://127.0.0.1:4207/join#invite=${token}`, code: 'A3F91B', expiresAt: '2099-12-06T12:00:00.000Z' } }));
  await login(page);
  await page.goto('/groups');
  await expect(page.getByRole('region', { name: 'Famille recette' })).toBeVisible();
  await page.locator('picture img').evaluate(image => image.decode());
  if (process.env.PR_UI_CAPTURE_DIR) {
    await mkdir(process.env.PR_UI_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'groups-selected-desktop.png') });
  }
  const createButton = page.getByRole('button', { name: 'Créer un groupe' }).filter({ visible: true }).first();
  await createButton.click();
  const createDialog = page.getByRole('dialog', { name: 'Créer un groupe' });
  await expect(createDialog).toBeVisible();
  await expect(createDialog.locator('#group-name')).toBeVisible();
  if (process.env.PR_UI_CAPTURE_DIR) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'groups-create-desktop.png') });
  await createDialog.getByRole('button', { name: /Fermer/ }).click();
  await expect(createDialog).toBeHidden();

  await page.getByRole('button', { name: 'Rejoindre par QR, code ou lien' }).click();
  const joinDialog = page.getByRole('dialog', { name: 'Rejoindre un groupe' });
  await expect(joinDialog).toBeVisible();
  if (process.env.PR_UI_CAPTURE_DIR) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'groups-join-desktop.png') });
  await joinDialog.getByRole('button', { name: /Fermer/ }).click();
  await expect(joinDialog).toBeHidden();

  const activeGroup = page.getByRole('region', { name: 'Famille recette' });
  await page.locator('app-ui-section-navigation').getByRole('button', { name: 'Membres' }).click();
  const inviteAction = activeGroup.locator('app-group-lifecycle-panel').getByRole('button', { name: 'Inviter des membres' });
  await expect(inviteAction).toBeVisible();
  await expect(activeGroup.getByText('Chargement des membres…')).toBeHidden();
  await expect(activeGroup.locator('app-group-lifecycle-panel app-ui-list-item').first()).toBeVisible();
  if (process.env.PR_UI_CAPTURE_DIR) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'groups-members-desktop.png') });
  await inviteAction.click();
  const inviteDialog = page.getByRole('dialog', { name: 'Inviter des membres' });
  await expect(inviteDialog).toBeVisible();
  await expect(inviteDialog.getByTestId('invitation-short-code')).toHaveText('A3F91B');
  await expect(inviteDialog.locator('qrcode')).toBeVisible();
  await expect(inviteDialog.getByText('Impossible de créer cette invitation.')).toHaveCount(0);
  const formWidth = (await inviteDialog.locator('app-qr-invitation-panel form').boundingBox()).width;
  const dropdownWidth = (await inviteDialog.locator('#qrGroup').boundingBox()).width;
  expect(Math.abs(formWidth - dropdownWidth)).toBeLessThan(2);
  const dropdownStyle = async locator => locator.evaluate(element => {
    const style = getComputedStyle(element);
    return { borderRadius: style.borderRadius, fontSize: style.fontSize, minHeight: style.minHeight };
  });
  expect(await dropdownStyle(inviteDialog.locator('#qrGroup'))).toEqual(await dropdownStyle(page.locator('#header-group')));
  await expect(page.locator('#header-group app-ui-icon-badge')).toBeVisible();
  if (process.env.PR_UI_CAPTURE_DIR) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'groups-invite-desktop.png') });
});

test('G1 · le groupe sélectionné propose une invitation sur mobile', async ({ page }) => {
  test.skip(page.viewportSize().width >= 1024, 'Parcours mobile');
  const token = 'x'.repeat(43);
  await page.route('https://worker.invalid/groups/famille/qr-invitations', route => route.fulfill({ json: { invitationId: 'fixture-invite', link: `http://127.0.0.1:4207/join#invite=${token}`, code: 'A3F91B', expiresAt: '2099-12-06T12:00:00.000Z' } }));
  await login(page);
  await page.goto('/groups');
  await expect(page.locator('#group-detail')).toBeVisible();
  const activeGroup = page.getByRole('region', { name: 'Famille recette' });
  if (process.env.PR_UI_CAPTURE_DIR) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'groups-selected-mobile.png') });
  await page.getByRole('tab', { name: 'Membres' }).click();
  const inviteButton = activeGroup.locator('app-group-lifecycle-panel').getByRole('button', { name: 'Inviter des membres' });
  await expect(inviteButton).toBeVisible();
  await expect(activeGroup.getByText('Chargement des membres…')).toBeHidden();
  await expect(activeGroup.locator('app-group-lifecycle-panel app-ui-list-item').first()).toBeVisible();
  if (process.env.PR_UI_CAPTURE_DIR) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'groups-members-mobile.png') });
  await inviteButton.click();
  const inviteDialog = page.getByRole('dialog', { name: 'Inviter des membres' });
  await expect(inviteDialog).toBeVisible();
  await expect(inviteDialog.getByTestId('invitation-short-code')).toHaveText('A3F91B');
  await expect(inviteDialog.locator('qrcode')).toBeVisible();
  await expect(inviteDialog.getByText('Impossible de créer cette invitation.')).toHaveCount(0);
  if (process.env.PR_UI_CAPTURE_DIR) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, 'groups-invite-mobile.png') });
});

test('G1 · partager une invitation distingue partage, copie et annulation', async ({ page }) => {
  test.skip(page.viewportSize().width < 1024, 'Parcours desktop');
  const token = 'x'.repeat(43);
  await page.route('https://worker.invalid/groups/famille/qr-invitations', route => route.fulfill({ json: { invitationId: 'fixture-invite', link: `http://127.0.0.1:4207/join#invite=${token}`, code: 'A3F91B', expiresAt: '2099-12-06T12:00:00.000Z' } }));
  await login(page);
  await page.goto('/groups');
  await page.locator('app-ui-section-navigation').getByRole('button', { name: 'Membres' }).click();
  await page.getByRole('region', { name: 'Famille recette' }).getByRole('button', { name: 'Inviter des membres' }).click();
  const dialog = page.getByRole('dialog', { name: 'Inviter des membres' });
  await expect(dialog.getByTestId('invitation-short-code')).toHaveText('A3F91B');
  const shareButton = dialog.getByRole('button', { name: 'Partager' });

  await page.evaluate(() => Object.defineProperty(navigator, 'share', { configurable: true, value: async () => {} }));
  await shareButton.click();
  await expect(dialog.getByText('Invitation partagée.')).toBeVisible();
  await expect(dialog.getByText('Lien copié.')).toHaveCount(0);

  await page.evaluate(() => Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { throw new DOMException('Cancelled', 'AbortError'); } }));
  await shareButton.click();
  await expect(dialog.getByText('Invitation partagée.')).toHaveCount(0);
  await expect(dialog.getByText('Partage impossible. Utilisez la copie du lien.')).toHaveCount(0);

  await page.evaluate(() => {
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { window.__copiedInvitation = text; } } });
  });
  await shareButton.click();
  await expect(dialog.getByText('Lien copié.')).toBeVisible();
  expect(await page.evaluate(() => window.__copiedInvitation)).toContain('/join#code=A3F91B');

  await page.evaluate(() => Object.defineProperty(navigator, 'share', { configurable: true, value: async () => { throw new Error('Share unavailable'); } }));
  await shareButton.click();
  await expect(dialog.getByText('Partage impossible. Utilisez la copie du lien.')).toBeVisible();
});

test('G1 · un nouveau membre peut créer ou rejoindre depuis la page vide', async ({ page }) => {
  const address = `groups-${crypto.randomUUID()}@example.invalid`;
  const authUrl = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
  const created = await fetch(`${authUrl}/accounts:signUp?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: address, password: 'Only-in-local-emulators-123' }) });
  expect(created.ok).toBeTruthy();
  const { localId } = await created.json();
  const verified = await fetch(`${authUrl}/accounts:update?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ localId, emailVerified: true }) });
  expect(verified.ok).toBeTruthy();
  await page.goto('/login');
  await page.locator('#login-email').fill(address);
  await page.locator('#login-password').fill('Only-in-local-emulators-123');
  await page.locator('form button[type=submit]').click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole('link', { name: '+ Créer mon premier groupe' }).click();
  await expect(page).toHaveURL(/\/groups$/);
  await expect(page.locator('#group-name')).toBeHidden();
  await page.locator('main').first().getByRole('button', { name: 'Créer un groupe', exact: true }).click();
  await expect(page.locator('#group-name')).toBeVisible();
  await page.goto('/groups');
  await expect(page.getByRole('button', { name: 'Rejoindre par QR, code ou lien' })).toBeVisible();
  if (process.env.PR_UI_CAPTURE_DIR) await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `groups-empty-${page.viewportSize().width}.png`) });
  if (page.viewportSize().width < 1024) {
    await expect(page.locator('#group-name')).toBeHidden();
    await page.getByRole('button', { name: 'Actions rapides' }).click();
    await page.getByRole('link', { name: 'Rejoindre un groupe' }).click();
  } else {
    await expect(page.locator('#group-name')).toBeHidden();
    await page.getByRole('button', { name: 'Rejoindre par QR, code ou lien' }).click();
  }
  const popup = page.getByRole('dialog', { name: 'Rejoindre un groupe' });
  await expect(popup).toBeVisible();
  await expect(popup.locator('#groups-invite-link')).toBeVisible();
});

test('G1 · le lien d’export ouvre le compte avec le groupe demandé', async ({ page }) => {
  await login(page);
  await page.goto('/account?exportGroup=voyage#export-history');
  await expect(page.locator('app-export-panel #exportGroup')).toContainText('Voyage recette');
});
