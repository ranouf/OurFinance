import { test, expect, login } from './fixtures.mjs';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { email, password } from './seed.mjs';

async function capture(page, project, name) {
  if (!process.env.PR7_CAPTURE_DIR || !['desktop', 'tablette', 'mobile'].includes(project)) return;
  await mkdir(process.env.PR7_CAPTURE_DIR, { recursive: true });
  await page.screenshot({ path: join(process.env.PR7_CAPTURE_DIR, `account-${name}-${project}.png`), fullPage: true });
}

test('A1 · Compte sépare profil, préférences, sécurité et données', async ({ page }, testInfo) => {
  // Une douzaine de pages rechargées : 30 s ne suffisent pas toujours sur une machine occupée.
  test.slow();
  await page.route('https://worker.invalid/groups/*/receipt-upload-jobs/cleanup', route =>
    route.fulfill({ status: 200, json: { pending: 0, receiptUploadJobs: { uploading: 0, cleanupPending: 0, more: false } } }));
  await login(page);
  await page.locator('header details summary').click();
  await capture(page, testInfo.project.name, 'profile-menu');
  await page.locator('header details').getByRole('link', { name: 'Profil', exact: true }).click();
  await expect(page).toHaveURL(/\/account\/profile$/);
  const hasNavigation = (page.viewportSize()?.width ?? 0) >= 768;
  await page.goto('/account');
  await expect(page).toHaveURL(hasNavigation ? /\/account$/ : /\/account\/profile$/);
  const account = page.locator('main').first();
  const art = account.locator('app-ui-banner .banner-art img');
  await expect(art).toBeVisible();
  await expect.poll(() => art.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
  const expectedArt = (page.viewportSize()?.width ?? 0) >= 1280 ? 'account-park-desktop.webp' : 'account-park-mobile-landscape.webp';
  expect(await art.evaluate(image => new URL(image.currentSrc).pathname)).toContain(expectedArt);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await expect(account.locator('#profile-name')).toBeVisible();
  const navigation = account.getByRole('navigation', { name: 'Mon compte' });
  if (hasNavigation) {
    await expect(navigation).toBeVisible();
    await expect(navigation.getByRole('link')).toHaveCount(4);
    await expect(navigation.locator('[aria-current="page"]')).toHaveText('Profil');
    await navigation.getByRole('link', { name: 'Profil', exact: true }).click();
    await expect(page).toHaveURL(/\/account\/profile$/);
    await expect(account.locator('#profile-name')).toBeVisible();
  } else await expect(navigation).toHaveCount(0);
  if (['tablette', 'mobile'].includes(testInfo.project.name)) await capture(page, testInfo.project.name, 'index');
  if (hasNavigation) {
    for (const section of ['profile', 'preferences', 'security', 'data']) {
      await page.goto(`/account/${section}`);
      if (page.viewportSize().width >= 1024) await expect(account.locator('app-ui-banner h1')).toBeVisible();
      await expect.poll(() => account.locator('app-ui-banner .banner-art img').evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
      const firstContent = section === 'profile' || section === 'preferences'
        ? account.locator('.account-detail form').first()
        : section === 'security'
          ? account.locator('.account-detail app-profile-panel section').first()
          : account.locator('.account-detail').getByRole('region').first();
      await expect(firstContent).toBeVisible();
      await expect.poll(async () => {
        const navigationTop = (await account.locator('.account-navigation').boundingBox()).y;
        const detailTop = (await firstContent.boundingBox()).y;
        return Math.abs(detailTop - navigationTop);
      }, { message: `${section} doit commencer à la hauteur de la navigation`, timeout: 5000 }).toBeLessThan(2);
    }
    await page.goto('/account/profile');
    await expect(account.locator('#profile-name')).toBeVisible();
  }
  await expect(account.locator('img[src*="profile-settings.webp"]')).toHaveCount(0);
  await expect(account.locator('#profile-language')).toHaveCount(0);
  await capture(page, testInfo.project.name, 'profile');

  await page.goto('/account/preferences');
  await expect(account.locator('#profile-language')).toBeVisible();
  await expect(account.locator('#profile-zone')).toBeVisible();
  // Le compte fictif n'a pas de nom, obligatoire pour enregistrer : defauts-tour-2 vérifie sa demande puis son retrait.
  await capture(page, testInfo.project.name, 'preferences');

  await page.goto('/account/security');
  await expect(account.getByRole('heading', { name: 'Méthodes de connexion' })).toBeVisible();
  await expect(account.getByRole('button', { name: /Se déconnecter|Déconnexion/ })).toHaveCount(0);
  await capture(page, testInfo.project.name, 'security');
  await page.locator('header details summary').click();
  await page.locator('header details').getByRole('button', { name: 'Déconnexion', exact: true }).click();
  const logoutDialog = page.getByRole('dialog');
  await expect(logoutDialog).toBeVisible();
  await logoutDialog.getByRole('button', { name: 'Rester connecté' }).click();
  await expect(logoutDialog).toHaveCount(0);
  await expect(page).toHaveURL(/\/account\/security$/);

  await page.goto('/account/data');
  const dataNav = account.getByRole('tablist', { name: 'Données' });
  await expect(dataNav.getByRole('tab')).toHaveCount(3);
  const tabPositions = await dataNav.getByRole('tab').evaluateAll(links => links.map(link => link.offsetTop));
  expect(new Set(tabPositions).size).toBe(1);
  for (const [view, panel] of [['import', 'app-import-panel'], ['backup', 'app-export-panel'], ['restore', 'app-restore-panel']]) {
    await account.getByRole('tab', { name: { import: 'Importer', backup: 'Sauvegarder', restore: 'Restaurer' }[view], exact: true }).click();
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
    if (view === 'restore') {
      await expect(account.locator(panel)).toContainText('Choisissez votre sauvegarde ZIP complète, puis sélectionnez les groupes');
      await expect(account.locator(panel)).not.toContainText('Restaurez les données d’un groupe depuis une sauvegarde ZIP.');
      await expect(account.locator('app-restore-panel input[type=checkbox]')).toHaveCount(0);
      await expect(account.locator('app-receipt-cleanup-panel')).toHaveCount(0);
      if (process.env.PR7_CAPTURE_DIR && ['desktop', 'mobile'].includes(testInfo.project.name)) {
        await mkdir(process.env.PR7_CAPTURE_DIR, { recursive: true });
        await account.locator(panel).screenshot({ path: join(process.env.PR7_CAPTURE_DIR, `account-restore-panel-${testInfo.project.name}.png`) });
      }
    }
    if (view === 'backup' && (page.viewportSize()?.width ?? 0) <= 390) {
      const panelWidth = await account.locator(panel).evaluate(element => element.getBoundingClientRect().width);
      const buttonWidth = await account.getByRole('button', { name: 'Télécharger la sauvegarde' }).evaluate(element => element.getBoundingClientRect().width);
      expect(buttonWidth).toBeGreaterThan(panelWidth * 0.75);
    }
    await capture(page, testInfo.project.name, view);
  }
});

test('A1 · sur mobile, le menu de l’avatar ouvre chaque section de Mon compte', async ({ page }, testInfo) => {
  test.setTimeout(60000);
  await login(page);
  const mobile = page.viewportSize().width < 768;
  const menu = page.locator('header details');
  const avatar = menu.locator('summary');
  const links = menu.getByRole('link');
  await avatar.click();
  await expect(links).toHaveText(mobile ? ['Profil', 'Préférences', 'Sécurité', 'Données'] : ['Profil', 'Préférences']);
  await expect(menu.getByRole('button', { name: 'Déconnexion', exact: true })).toBeVisible();
  await expect(menu.locator('[aria-current="page"]')).toHaveCount(0);
  await capture(page, testInfo.project.name, 'avatar-menu');
  await page.keyboard.press('Escape');
  await expect(menu).not.toHaveAttribute('open');
  await expect(avatar).toBeFocused();
  if (mobile) {
    for (const [label, path, content] of [
      ['Profil', 'profile', '#profile-name'],
      ['Préférences', 'preferences', '#profile-language'],
      ['Sécurité', 'security', 'app-profile-panel section'],
      ['Données', 'data', 'app-import-panel'],
    ]) {
      await avatar.click();
      await links.filter({ hasText: label }).click();
      await expect(page).toHaveURL(new RegExp(`/account/${path}$`));
      await expect(menu).not.toHaveAttribute('open');
      await expect(page.locator('main app-ui-banner h1')).toHaveText(label);
      await expect(page.locator('main').first().locator(content).first()).toBeVisible();
      await expect(page.getByRole('navigation', { name: 'Mon compte' })).toHaveCount(0);
      await expect(page.locator('main a[href="/account"]')).toHaveCount(0);
      await avatar.click();
      await expect(menu.locator('[aria-current="page"]')).toHaveText(label);
      const box = await menu.locator(':scope > div').boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(page.viewportSize().width);
      await page.keyboard.press('Escape');
    }
    // Au clavier : l'avatar s'ouvre avec Entrée, puis Tab parcourt les sections.
    await avatar.press('Enter');
    await page.keyboard.press('Tab');
    await expect(links.filter({ hasText: 'Profil' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/account\/profile$/);
    await expect(avatar).toBeFocused();
  }
});

test('A1 · passer de l’ordinateur au mobile garde la saisie en cours dans Profil', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  await login(page);
  await page.goto('/account');
  await expect(page.locator('main app-ui-banner h1')).toHaveText('Mon compte');
  await page.locator('#profile-name').fill('Saisie en cours');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('main app-ui-banner h1')).toHaveText('Profil');
  await expect(page.getByRole('navigation', { name: 'Mon compte' })).toHaveCount(0);
  await expect(page.locator('#profile-name')).toHaveValue('Saisie en cours');
  await page.locator('header details summary').click();
  await expect(page.locator('header details [aria-current="page"]')).toHaveText('Profil');
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByRole('navigation', { name: 'Mon compte' })).toBeVisible();
  await expect(page.locator('#profile-name')).toHaveValue('Saisie en cours');
});

test('A1 · le titre du bandeau Compte reste dans son illustration sur mobile', async ({ page }, testInfo) => {
  test.skip(!['mobile', 'petit-mobile'].includes(testInfo.project.name));
  await login(page);
  for (const path of ['/account', '/account/profile', '/account/preferences', '/account/security', '/account/data']) {
    await page.goto(path);
    const banner = page.locator('main app-ui-banner').first();
    await expect(banner.locator('h1')).toBeVisible();
    await expect(banner.locator('p')).toBeHidden();
    await expect.poll(() => banner.locator('.banner-art img').evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
    const title = await banner.locator('h1').boundingBox();
    const art = await banner.locator('.banner-art').boundingBox();
    expect(title.y, `${path} : titre au-dessus du bandeau`).toBeGreaterThanOrEqual(art.y);
    expect(title.y + title.height, `${path} : titre sous le bandeau`).toBeLessThanOrEqual(art.y + art.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
  await page.goto('/account/profile');
  const address = page.locator('app-profile-panel').getByText(email, { exact: true });
  await expect(address).toBeVisible();
  expect(await address.evaluate(element => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getClientRects().length;
  }), 'une adresse courte ne doit pas être coupée').toBe(1);
  await capture(page, testInfo.project.name, 'profile-banner');
});

test('A1 · la restauration attend le transfert puis affiche le ZIP sans recharger la page', async ({ page }, testInfo) => {
  await page.clock.install();
  let uploading = true;
  await page.route('https://worker.invalid/groups/*/receipt-upload-jobs/cleanup', route => {
    const groupId = new URL(route.request().url()).pathname.split('/')[2];
    return route.fulfill({ status: 200, json: { pending: 0, receiptUploadJobs: { uploading: uploading && groupId === 'famille' ? 1 : 0, cleanupPending: 0, more: false } } });
  });
  await login(page);
  await page.goto('/account/data?view=restore');
  const panel = page.locator('app-restore-panel');
  await expect(panel).toContainText('Un reçu est en cours de transfert');
  await expect(panel.locator('input[type=file]')).toHaveCount(0);
  await expect(panel.getByRole('button', { name: 'Vérifier la sauvegarde' })).toHaveCount(0);
  await capture(page, testInfo.project.name, 'restore-upload-blocked');
  uploading = false;
  await page.clock.fastForward(15000);
  await expect(panel.locator('input[type=file]')).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Vérifier la sauvegarde' })).toBeVisible();
  await expect(panel).not.toContainText('Un reçu est en cours de transfert');
  await capture(page, testInfo.project.name, 'restore-upload-ready');
});

test('A1 · un nettoyage privé en attente ouvre une étape temporaire au prochain login', async ({ page }, testInfo) => {
  let scans = 0;
  let cleanups = 0;
  await page.route('https://worker.invalid/groups/*/receipt-upload-jobs/cleanup', route => {
    if (route.request().method() === 'GET') {
      scans++;
      const id = new URL(route.request().url()).pathname.split('/')[2];
      return route.fulfill({ status: 200, json: { pending: id === 'famille' ? 2 : 0 } });
    }
    cleanups++;
    const pending = cleanups === 1 ? 1 : 0;
    return new Promise(resolve => setTimeout(resolve, 900)).then(() => route.fulfill({ status: pending ? 202 : 200, json: { cleaned: 1, pending } }));
  });
  await login(page);
  const gate = page.locator('app-receipt-cleanup-gate');
  await expect(gate.getByRole('dialog', { name: 'Nettoyage des fichiers privés' })).toBeVisible();
  await expect(gate).toContainText('Famille recette');
  if (process.env.PR7_CAPTURE_DIR && ['desktop', 'mobile'].includes(testInfo.project.name)) {
    await mkdir(process.env.PR7_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.PR7_CAPTURE_DIR, `account-private-cleanup-gate-${testInfo.project.name}.png`) });
  }
  await expect(gate).toContainText('Nettoyés : 1 · En attente : 1');
  if (process.env.PR7_CAPTURE_DIR && ['desktop', 'mobile'].includes(testInfo.project.name)) {
    await page.screenshot({ path: join(process.env.PR7_CAPTURE_DIR, `account-private-cleanup-gate-progress-${testInfo.project.name}.png`) });
  }
  await expect(gate.getByRole('dialog')).toBeHidden();
  expect(scans).toBe(2);
  expect(cleanups).toBe(2);
});

test('A1 · les parcours Compte et Soldes suivent la langue enregistrée, même sans groupe', async ({ page }) => {
  const address = `lang-${crypto.randomUUID()}@example.invalid`;
  const authApi = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/';
  const signup = await fetch(`${authApi}accounts:signUp?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: address, password }),
  });
  expect(signup.ok).toBe(true);
  const { localId } = await signup.json();
  const verified = await fetch(`${authApi}accounts:update?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ localId, emailVerified: true }),
  });
  expect(verified.ok).toBe(true);
  await page.goto('/login');
  await page.locator('#login-email').fill(address);
  await page.locator('#login-password').fill(password);
  await page.locator('form button[type=submit]').click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto('/account/profile');
  await page.locator('app-profile-panel #profile-name').fill('Profil de recette');
  await page.locator('app-profile-panel button[type=submit]').click();
  await expect(page.locator('app-profile-panel').getByRole('status').first()).toBeVisible();
  for (const choice of [
    { option: 'English', lang: 'en', account: 'My account', balances: 'Settle up', backup: 'Back up' },
    { option: '日本語', lang: 'ja', account: 'アカウント', balances: '精算する', backup: 'バックアップ' },
  ]) {
    await page.goto('/account/preferences');
    await page.locator('#profile-language').click();
    await page.getByRole('option', { name: choice.option }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', choice.lang);
    await page.locator('app-profile-panel button[type=submit]').click();
    await expect(page.locator('app-profile-panel').getByRole('status').first()).toBeVisible();
    await page.goto('/balances');
    await expect(page.locator('main').first().getByRole('heading', { name: choice.balances })).toBeVisible();
    await expect(page.locator('main').first()).toContainText(choice.lang === 'en' ? 'Choose or create a group' : 'グループを選択または作成');
    await page.goto('/account/data?view=backup');
    if ((page.viewportSize()?.width ?? 0) >= 768) {
      await expect(page.locator('main').first().getByRole('navigation', { name: choice.account })).toBeVisible();
    }
    await expect(page.locator('main').first().getByRole('tab', { name: choice.backup })).toBeVisible();
    await expect(page.locator('main').first()).toContainText(choice.lang === 'en' ? 'Create or join a group' : 'グループを作成するか参加');
  }
});

test('A1 · les anciennes ancres Compte ouvrent leur section dédiée', async ({ page }) => {
  await login(page);
  await page.goto('/account#activity');
  await expect(page).toHaveURL(/\/groups$/);
  await expect(page.locator('app-activity-history')).toBeVisible();
  await page.goto('/account#import-expenses');
  await expect(page).toHaveURL(/\/account\/data\?view=import$/);
  await page.goto('/account#export-history');
  await expect(page).toHaveURL(/\/account\/data\?view=export$/);
});

test('A1/M3 · sauvegarde des groupes et reprise sûre après une réponse de restauration perdue', async ({ page }) => {
  await page.route('https://worker.invalid/groups/*/receipt-upload-jobs/cleanup', route =>
    route.fulfill({ status: 200, json: { pending: 0, receiptUploadJobs: { uploading: 0, cleanupPending: 0, more: false } } }));
  const auth = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  expect(auth.ok).toBe(true);
  const { localId } = await auth.json();
  const memberAuth = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'alex@example.invalid', password, returnSecureToken: true }),
  });
  expect(memberAuth.ok).toBe(true);
  const { localId: memberId } = await memberAuth.json();
  const groups = { famille: { name: 'Famille recette', currency: 'CAD' }, voyage: { name: 'Voyage recette', currency: 'EUR' } };
  const requested = [];
  const previewed = [];
  const restored = [];
  let pendingReceiptOnce = true;
  let interruptRestore = false;
  let committedAttempt;
  let outcomeChecks = 0;
  await page.route('https://worker.invalid/groups/*/backup/snapshot', route => {
    const id = new URL(route.request().url()).pathname.split('/')[2];
    requested.push(id);
    const group = groups[id];
    if (!group) return route.fulfill({ status: 404 });
    return route.fulfill({ json: {
      format: 'OurFinanceGroupExport', version: 2, snapshotMode: 'server_transaction', exportedAt: '2026-12-02T18:00:00.000Z',
      group: { id, ...group }, members: [{ userId: localId, role: 'owner', status: 'active' }, { userId: memberId, role: 'member', status: id === 'famille' ? 'active' : 'revoked' }],
      expenses: [], settlements: [], importedRecords: [], categories: [], receipts: [], expenseAuthors: [],
      receiptOwners: [], receiptAssets: [], comments: [], activity: [], importBatches: [],
      preferences: [{ userId: localId, modeJson: null, memberIds: [], updatedAt: null }, { userId: memberId, modeJson: null, memberIds: [], updatedAt: null }],
    } });
  });
  await page.route('https://worker.invalid/groups/*/backup/preview', route => {
    previewed.push(new URL(route.request().url()).pathname.split('/')[2]);
    if (pendingReceiptOnce) {
      pendingReceiptOnce = false;
      return route.fulfill({ status: 409, json: { error: 'pending_media_cleanup' } });
    }
    return route.fulfill({ json: { create: 0, replace: 0, delete: 0 } });
  });
  await page.route('https://worker.invalid/groups/*/backup/restores/*/outcome', route => {
    outcomeChecks++;
    const restoreId = new URL(route.request().url()).pathname.split('/').at(-2);
    return route.fulfill({ status: 200, json: { restoreId, outcome: restoreId === committedAttempt ? 'committed' : 'locked' } });
  });
  await page.route('https://worker.invalid/groups/*/backup/restores/*', route => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() === 'GET' && path.endsWith('/current')) {
      return route.fulfill({ status: 200, json: { status: committedAttempt ? 'active' : 'locked', restoreId: committedAttempt } });
    }
    if (route.request().method() !== 'POST') return route.abort();
    restored.push(path.split('/')[2]);
    if (interruptRestore) {
      committedAttempt = path.split('/').at(-1);
      return route.abort('failed');
    }
    return route.fulfill({ status: 200, json: { cleanupPending: false } });
  });
  await login(page);
  await page.goto('/account/data?view=backup');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Télécharger la sauvegarde' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^ourfinance-tous-groupes-v2-\d{4}-\d{2}-\d{2}\.zip$/);
  const bytes = await readFile(await download.path());
  expect(bytes.subarray(0, 4).toString('hex')).toBe('504b0304');
  expect(bytes.byteLength).toBeGreaterThan(200);
  expect(requested).toEqual(['famille', 'voyage']);
  await expect(page.getByText('Sauvegarde des groupes prête.', { exact: false })).toBeVisible();
  await page.goto('/account/data?view=restore');
  const restore = page.locator('app-restore-panel');
  await expect(restore.locator('input[type=checkbox]')).toHaveCount(0);
  await restore.locator('input[type=file]').setInputFiles({ name: download.suggestedFilename(), mimeType: 'application/zip', buffer: bytes });
  await expect(restore.getByRole('checkbox', { name: 'Famille recette' })).toBeChecked();
  await expect(restore.getByRole('checkbox', { name: 'Voyage recette' })).toBeChecked();
  await restore.getByRole('checkbox', { name: 'Voyage recette' }).uncheck();
  await expect(restore.getByRole('checkbox', { name: 'Famille recette' })).toBeChecked();
  await restore.getByRole('checkbox', { name: 'Voyage recette' }).check();
  await expect(restore.getByRole('button', { name: 'Vérifier la sauvegarde' })).toBeEnabled();
  await capture(page, (page.viewportSize()?.width ?? 0) < 768 ? 'mobile' : 'desktop', 'restore-full-zip-selected');
  await restore.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
  await expect(restore.getByText('Un transfert de reçu est en cours ou attend un nettoyage', { exact: false })).toBeVisible();
  await expect(restore.locator('input[type=file]')).not.toHaveAttribute('aria-invalid', 'true');
  await expect(restore.getByText('Pour confirmer la restauration des groupes sélectionnés')).toHaveCount(0);
  await capture(page, (page.viewportSize()?.width ?? 0) < 768 ? 'mobile' : 'desktop', 'restore-pending-receipt');
  await restore.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
  await expect(restore.getByText('Pour confirmer la restauration des groupes sélectionnés')).toBeVisible();
  expect(previewed).toEqual(['famille', 'famille', 'voyage']);
  await restore.locator('[name=restoreConfirmation]').fill('RESTAURER');
  await restore.getByRole('button', { name: 'Remplacer les données du groupe' }).click();
  await expect(restore.getByText('Famille recette · Restauration terminée.', { exact: false })).toBeVisible();
  await expect(restore.getByText('Voyage recette · Restauration terminée.', { exact: false })).toBeVisible();
  await expect(restore.getByRole('button', { name: 'Actualiser le groupe' })).toHaveCount(0);
  expect(restored).toEqual(['famille', 'voyage']);
  await capture(page, (page.viewportSize()?.width ?? 0) < 768 ? 'mobile' : 'desktop', 'restore-full-zip-complete');

  // A lost response after submission must preserve the attempt and never submit it again.
  interruptRestore = true;
  await page.goto('/account/data?view=restore');
  await restore.locator('input[type=file]').setInputFiles({ name: download.suggestedFilename(), mimeType: 'application/zip', buffer: bytes });
  await restore.getByRole('checkbox', { name: 'Voyage recette' }).uncheck();
  await restore.getByRole('button', { name: 'Vérifier la sauvegarde' }).click();
  await expect(restore.getByText('Pour confirmer le remplacement, saisissez exactement le nom du groupe.')).toBeVisible();
  await restore.locator('[name=restoreConfirmation]').fill('Famille recette');
  await restore.getByRole('button', { name: 'Remplacer les données du groupe' }).click();
  await expect(restore.getByRole('button', { name: 'Vérifier le résultat de cette tentative' })).toBeVisible();
  await expect(restore.locator('input[type=file]')).toBeDisabled();
  await page.reload();
  await expect(restore.getByText('Restauration terminée.', { exact: false })).toBeVisible();
  expect(outcomeChecks).toBe(1);
  expect(restored).toEqual(['famille', 'voyage', 'famille']);
});

test('A1 · la sauvegarde inclut aussi un groupe archivé appartenant au compte', async ({ page }) => {
  const address = `archived-${crypto.randomUUID()}@example.invalid`;
  const authApi = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/';
  const auth = await fetch(`${authApi}accounts:signUp?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: address, password }),
  });
  expect(auth.ok).toBe(true);
  const { localId } = await auth.json();
  const verified = await fetch(`${authApi}accounts:update?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ localId, emailVerified: true }),
  });
  expect(verified.ok).toBe(true);
  const id = `archive-qa-${Date.now()}`;
  const root = `http://${process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'}/v1/projects/ourfinance-test/databases/(default)/documents/`;
  const write = async (path, fields) => {
    const response = await fetch(root + path, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ fields }) });
    expect(response.ok).toBe(true);
  };
  try {
    await write(`groups/${id}`, { name: { stringValue: 'Archives recette' }, currencyCode: { stringValue: 'CAD' }, ownerId: { stringValue: localId }, status: { stringValue: 'archived' } });
    await write(`groups/${id}/members/${localId}`, { status: { stringValue: 'active' }, role: { stringValue: 'owner' } });
    await write(`users/${localId}/groupMemberships/${id}`, { status: { stringValue: 'active' }, groupId: { stringValue: id } });
    await page.goto('/login');
    await page.locator('#login-email').fill(address);
    await page.locator('#login-password').fill(password);
    await page.locator('form button[type=submit]').click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto('/groups');
    await page.getByRole('button', { name: /Groupes archivés/ }).click();
    await page.locator(`#group-card-${page.viewportSize().width >= 1024 ? 'archive-desktop-' : ''}${id}`).click();
    await page.getByRole('link', { name: 'Sauvegarder' }).click();
    await expect(page).toHaveURL(/\/account\/data\?view=backup/);
    await expect(page.locator('app-export-panel')).toContainText('Archives recette · CAD');
  } finally {
    for (const path of [`users/${localId}/groupMemberships/${id}`, `groups/${id}/members/${localId}`, `groups/${id}`]) {
      await fetch(root + path, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });
    }
  }
});

test('A1 · la sauvegarde inclut un groupe rejoint dans le ZIP sans le rendre restaurable', async ({ page }, testInfo) => {
  const address = `joined-${crypto.randomUUID()}@example.invalid`;
  const authApi = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/';
  const auth = await fetch(`${authApi}accounts:signUp?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: address, password }),
  });
  expect(auth.ok).toBe(true);
  const { localId } = await auth.json();
  const verified = await fetch(`${authApi}accounts:update?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ localId, emailVerified: true }),
  });
  expect(verified.ok).toBe(true);
  const id = `joined-qa-${Date.now()}`;
  const root = `http://${process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'}/v1/projects/ourfinance-test/databases/(default)/documents/`;
  const write = async (path, fields) => {
    const response = await fetch(root + path, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ fields }) });
    expect(response.ok).toBe(true);
  };
  try {
    await write(`groups/${id}`, { name: { stringValue: 'Amis rejoints' }, currencyCode: { stringValue: 'CAD' }, ownerId: { stringValue: 'other-owner' }, status: { stringValue: 'active' } });
    await write(`groups/${id}/members/other-owner`, { status: { stringValue: 'active' }, role: { stringValue: 'owner' } });
    await write(`groups/${id}/members/${localId}`, { status: { stringValue: 'active' }, role: { stringValue: 'member' } });
    await write(`users/${localId}/groupMemberships/${id}`, { status: { stringValue: 'active' }, groupId: { stringValue: id } });
    await page.goto('/login');
    await page.locator('#login-email').fill(address);
    await page.locator('#login-password').fill(password);
    await page.locator('form button[type=submit]').click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto('/account/data?view=backup');
    const panel = page.locator('app-export-panel');
    await expect(panel).toContainText('Amis rejoints · CAD · consultation uniquement');
    await expect(panel.getByRole('button', { name: 'Télécharger la sauvegarde' })).toBeEnabled();
    await capture(page, testInfo.project.name, 'joined-backup');
    if (process.env.PR7_CAPTURE_DIR && testInfo.project.name === 'mobile') {
      await page.screenshot({ path: join(process.env.PR7_CAPTURE_DIR, 'account-joined-backup-mobile-top.png') });
      await panel.getByRole('button', { name: 'Télécharger la sauvegarde' }).scrollIntoViewIfNeeded();
      await page.screenshot({ path: join(process.env.PR7_CAPTURE_DIR, 'account-joined-backup-mobile-bottom.png') });
    }
    await panel.getByRole('checkbox', { name: 'Inclure les reçus privés' }).uncheck();
    const downloadPromise = page.waitForEvent('download');
    await panel.getByRole('button', { name: 'Télécharger la sauvegarde' }).click();
    const download = await downloadPromise;
    const bytes = await readFile(await download.path());
    expect(bytes.toString('utf8')).toContain('member-consultation');
    expect(bytes.toString('utf8')).toContain(id);
  } finally {
    for (const path of [`users/${localId}/groupMemberships/${id}`, `groups/${id}/members/${localId}`, `groups/${id}/members/other-owner`, `groups/${id}`]) {
      await fetch(root + path, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });
    }
  }
});
