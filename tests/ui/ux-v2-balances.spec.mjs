import { test, expect, login } from './fixtures.mjs';
import { expectHeaderGroup, selectHeaderGroup } from './header-picker.mjs';
import { email, password, projectId } from './seed.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

async function openRepaymentViaQuickMenu(page) {
  await page.getByRole('button', { name: 'Actions rapides' }).click();
  await page.getByRole('link', { name: 'Rembourser une dette' }).click();
}

test('B1 · sans groupe, Soldes affiche l’état vide sans séparateur isolé', async ({ page }) => {
  const address = `soldes-vide-${crypto.randomUUID()}@example.invalid`;
  const api = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/';
  const signup = await fetch(`${api}accounts:signUp?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: address, password }),
  });
  expect(signup.ok).toBe(true);
  const { localId } = await signup.json();
  const verified = await fetch(`${api}accounts:update?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ localId, emailVerified: true }),
  });
  expect(verified.ok).toBe(true);
  await page.goto('/login');
  await page.locator('#login-email').fill(address);
  await page.locator('#login-password').fill(password);
  await page.locator('form button[type=submit]').click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto('/balances');
  const content = page.locator('main').first();
  await expect(content.locator('.balances-hero-group')).toHaveCount(0);
  await expect(content.locator('app-ui-banner .banner-copy')).toContainText('Qui doit quoi, et comment enregistrer un remboursement.');
  await expect(content).toContainText('Choisissez ou créez un groupe pour consulter ses soldes.');
});

test('B1 · la page utilise le groupe courant et colore créances et dettes', async ({ page }, testInfo) => {
  await login(page);
  await page.goto('/balances');
  await expect(page.locator('#global-expense-search')).toBeVisible();
  if (testInfo.project.name === 'desktop') {
    await expect(page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('link', { name: 'Soldes' })).toHaveClass(/pop-nav-active/);
  }
  const content = page.locator('main').first();
  await expect(content.getByRole('heading', { name: 'Équilibrer les comptes' })).toBeVisible();
  const heroArt = content.locator('app-ui-banner .banner-art img');
  await expect(heroArt).toBeVisible();
  await expect.poll(() => heroArt.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true);
  const expectedArt = testInfo.project.name !== 'desktop' ? 'balances-scooter-mobile-landscape.webp' : 'balances-scooter-desktop-v2.webp';
  expect(await heroArt.evaluate((image, filename) => new URL(image.currentSrc).pathname.endsWith(filename), expectedArt)).toBe(true);
  if (testInfo.project.name === 'petit-mobile' || testInfo.project.name === 'mobile') {
    const heroBox = await content.locator('app-ui-banner .banner').boundingBox();
    expect(heroBox.width / heroBox.height).toBeGreaterThan(2);
  }
  await expectHeaderGroup(page, 'famille');
  await expect(content.locator('#balanceGroup')).toHaveCount(0);
  await expect(content.locator('#settlementHistoryGroup')).toHaveCount(0);
  await expect(content.locator('#settlementGroup')).toHaveCount(0);
  const summary = content.locator('app-balance-summary');
  const metricCards = summary.locator('.balance-metrics app-ui-metric-card');
  await expect(metricCards).toHaveCount(3);
  await expect(metricCards.first().locator(':scope > div')).toHaveCSS('background-color', 'rgb(255, 255, 255)');
  const metricTops = await metricCards.evaluateAll(cards => cards.map(card => card.getBoundingClientRect().top));
  expect(Math.max(...metricTops) - Math.min(...metricTops)).toBeLessThan(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  await expect(summary.locator('.balance-transfer-row strong.text-emerald-700').first()).toContainText(/\d+,\d{2}/);
  await expect(metricCards.nth(1).locator(':scope > div')).toHaveClass(/bg-emerald-50/);
  await expect(metricCards.nth(2).locator(':scope > div')).toHaveClass(/bg-pop-peach/);
  await expect(summary.locator('details')).toHaveCount(0);
  await expect(summary.getByRole('heading', { name: 'Qui doit quoi ?' })).toBeVisible();
  await expect(summary.locator('.balance-transfer-row').first()).toContainText(/vous doit|Vous devez à/);
  await expect(summary.locator('.balance-transfer-row .balance-avatar').first()).toContainText(/\p{L}{1,2}/u);
  await expect(summary.getByRole('listitem').last()).toContainText(/\d+,\d{2}/);
  await expect(summary.locator('app-settlement-history')).toBeVisible();
  await expect(summary.getByRole('button', { name: 'Actualiser' })).toHaveCount(0);
  if (process.env.PR6_CAPTURE_DIR) {
    await mkdir(process.env.PR6_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.PR6_CAPTURE_DIR, `balances-${testInfo.project.name}.png`), fullPage: true });
    await page.screenshot({ path: join(process.env.PR6_CAPTURE_DIR, `balances-${testInfo.project.name}-viewport.png`) });
  }
});

test('B2 · le remboursement mobile ouvre un popup et prévisualise le paiement', async ({ page }, testInfo) => {
  await login(page);
  await page.goto('/balances');
  if (testInfo.project.name === 'desktop') {
    await expect(page.locator('app-settlement-form')).toBeVisible();
  } else {
    await expect(page.getByRole('link', { name: 'Enregistrer un remboursement' })).toHaveCount(0);
    await openRepaymentViaQuickMenu(page);
    await expect(page).toHaveURL(/\/balances\?view=form/);
    const popup = page.getByRole('dialog', { name: 'Déclarer un remboursement' });
    await expect(popup).toBeVisible();
    await expect(popup.locator('#settlement-recipient')).toBeVisible();
    await expect(page.locator('app-balance-summary')).toBeVisible();
    if (testInfo.project.name === 'mobile' || testInfo.project.name === 'petit-mobile') {
      const bounds = await popup.boundingBox();
      expect(bounds.width).toBe(page.viewportSize().width);
      expect(bounds.height).toBeLessThan(page.viewportSize().height);
      expect(bounds.y + bounds.height).toBeLessThan(page.viewportSize().height - 55);
    }
    if (process.env.PR6_CAPTURE_DIR) {
      await mkdir(process.env.PR6_CAPTURE_DIR, { recursive: true });
      await page.screenshot({ path: join(process.env.PR6_CAPTURE_DIR, `repayment-popup-${testInfo.project.name}.png`) });
    }
  }
  const form = page.locator('app-settlement-form');
  await expect(form.locator('#settlement-recipient')).toBeVisible();
  await expect(form.getByText('Aucun argent n’est transféré.')).toHaveCount(0);
  await expect(form.getByLabel('Devise du groupe : CAD')).toBeVisible();
  await expect(form.locator('input[readonly]')).toHaveCount(0);
  await form.locator('#settlement-recipient').click();
  await expect(form.getByRole('option')).toHaveCount(2);
  await form.getByRole('option').last().click();
  await form.locator('[name=settlementAmount]').fill('2,50');
  await expect(form.getByText('Avant de confirmer')).toBeVisible();
  await expect(form.getByText('Cet enregistrement ne transfère pas d’argent.')).toHaveCount(0);
  if (process.env.PR6_CAPTURE_DIR) {
    await mkdir(process.env.PR6_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.PR6_CAPTURE_DIR, `repayment-${testInfo.project.name}.png`), fullPage: true });
  }
});

test('B2 · fermer le popup de remboursement revient aux soldes', async ({ page }) => {
  test.skip(page.viewportSize()?.width !== 390, 'Parcours mobile à 390 px');
  await login(page);
  await page.goto('/balances?view=form');
  const popup = page.getByRole('dialog', { name: 'Déclarer un remboursement' });
  await expect(popup).toBeVisible();
  await popup.getByRole('button', { name: 'Fermer la fenêtre' }).click();
  await expect(popup).toBeHidden();
  await expect(page).toHaveURL(/\/balances$/);
  await expect(page.locator('app-balance-summary')).toBeVisible();
});

test('B2 · cliquer une dette préremplit le remboursement sans case de sélection', async ({ page }, testInfo) => {
  test.skip(!['mobile', 'desktop'].includes(testInfo.project.name), 'Rendu mobile et desktop');
  await login(page, 'alex@example.invalid');
  await page.goto('/balances');
  const summary = page.locator('app-balance-summary');
  const debt = summary.locator('.balance-transfer-action').first();
  await expect(debt).toBeVisible();
  await expect(summary.locator('input[type=checkbox], input[type=radio]')).toHaveCount(0);
  const amount = (await debt.locator('strong').innerText()).trim();
  await debt.click();
  await expect(debt).toHaveClass(/balance-transfer-active/);
  if (testInfo.project.name === 'mobile') await expect(page.getByRole('dialog', { name: 'Déclarer un remboursement' })).toBeVisible();
  const form = page.locator('app-settlement-form');
  await expect(form.locator('[name=settlementAmount]')).toHaveValue(amount.replace(/[^\d,.-]/g, ''));
  await expect(form.locator('#settlement-recipient')).not.toContainText('Choisir un membre');
  await expect(form.getByText('Avant de confirmer')).toBeVisible();
  const frieze = page.locator('.pop-footer-frieze');
  await expect(frieze).toHaveCSS('position', 'fixed');
  if (process.env.PR6_CAPTURE_DIR) {
    await mkdir(process.env.PR6_CAPTURE_DIR, { recursive: true });
    if (testInfo.project.name === 'desktop') await page.setViewportSize({ width: 1280, height: 1150 });
    await page.screenshot({ path: join(process.env.PR6_CAPTURE_DIR, `balances-selected-${testInfo.project.name}.png`) });
  }
});

test('B2 · choisir deux dettes successives remplace le destinataire et le montant', async ({ page }, testInfo) => {
  test.skip(!['mobile', 'desktop'].includes(testInfo.project.name), 'Parcours mobile et desktop');
  const groupId = `prefill-${crypto.randomUUID()}`;
  const auth = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/';
  const root = `http://${process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'}/v1/projects/${projectId}/databases/(default)/documents/`;
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer owner' };
  const createUser = async label => {
    const address = `${label}-${crypto.randomUUID()}@example.invalid`;
    const signup = await fetch(`${auth}accounts:signUp?key=demo`, { method: 'POST', headers, body: JSON.stringify({ email: address, password }) });
    expect(signup.ok).toBe(true);
    const id = (await signup.json()).localId;
    const verified = await fetch(`${auth}accounts:update?key=demo`, { method: 'POST', headers, body: JSON.stringify({ localId: id, emailVerified: true, displayName: label }) });
    expect(verified.ok).toBe(true);
    return { id, address };
  };
  const camille = await createUser('camille-prefill');
  const alex = await createUser('alex-prefill');
  const yuu = await createUser('yuu-prefill');
  const stringFields = fields => Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, { stringValue: value }]));
  const write = async (path, fields) => {
    const response = await fetch(root + path, { method: 'PATCH', headers, body: JSON.stringify({ fields }) });
    expect(response.ok, await response.text()).toBe(true);
  };
  await write(`groups/${groupId}`, stringFields({ name: 'Test sélection des dettes', currencyCode: 'CAD', ownerId: camille.id, status: 'active' }));
  for (const [id, name, role] of [[camille.id, 'Camille', 'owner'], [alex.id, 'Alex', 'member'], [yuu.id, 'Yuu', 'member']]) {
    await write(`groups/${groupId}/members/${id}`, stringFields({ status: 'active', role, displayName: name }));
    await write(`users/${id}/groupMemberships/${groupId}`, stringFields({ groupId, status: 'active' }));
  }
  const allocation = (userId, amountMinor) => ({ mapValue: { fields: { userId: { stringValue: userId }, amountMinor: { integerValue: String(amountMinor) } } } });
  for (const [name, payer, amount] of [['camille', camille.id, 500], ['yuu', yuu.id, 1200]]) {
    await write(`groups/${groupId}/expenses/${name}`, {
      ...stringFields({ createdBy: payer, date: '2026-11-19', description: `Dépense ${name}`, currency: 'CAD', categoryId: 'restaurant' }),
      amountMinor: { integerValue: String(amount) },
      payments: { arrayValue: { values: [allocation(payer, amount)] } },
      allocations: { arrayValue: { values: [allocation(alex.id, amount)] } },
    });
  }
  await login(page, alex.address, 'Test sélection des dettes');
  await page.goto('/balances');
  const summary = page.locator('app-balance-summary');
  await expect(summary.locator('.balance-transfer-action')).toHaveCount(2);
  let previousRow;
  let previousRecipient;
  for (const amount of ['5,00', '12,00']) {
    const row = summary.locator('.balance-transfer-action').filter({ hasText: `${amount} $` });
    await row.click();
    await expect(row).toHaveClass(/balance-transfer-active/);
    if (previousRow) await expect(previousRow).not.toHaveClass(/balance-transfer-active/);
    const form = page.locator('app-settlement-form');
    const recipient = form.locator('#settlement-recipient');
    await expect(recipient).not.toContainText('Choisir un membre');
    if (previousRecipient) await expect(recipient).not.toHaveText(previousRecipient);
    previousRecipient = await recipient.innerText();
    await expect(form.locator('[name=settlementAmount]')).toHaveValue(amount);
    if (testInfo.project.name === 'mobile') {
      await expect(page.getByRole('dialog', { name: 'Déclarer un remboursement' })).toBeVisible();
      await form.getByRole('button', { name: 'Fermer la fenêtre' }).click();
      await expect(page.getByRole('dialog', { name: 'Déclarer un remboursement' })).toBeHidden();
    }
    previousRow = row;
  }
});

test('B3 · une personne débitrice voit le restant et ne peut enregistrer plus que la suggestion', async ({ page }, testInfo) => {
  await login(page, 'alex@example.invalid');
  await page.goto(testInfo.project.name === 'desktop' ? '/balances' : '/balances?view=form');
  const form = page.locator('app-settlement-form');
  await form.locator('#settlement-recipient').click();
  await expect(form.getByRole('option')).toHaveCount(2);
  await form.getByRole('option').last().click();
  const amount = form.locator('[name=settlementAmount]');
  await amount.fill('2,50');
  await expect(form.getByText('Montant restant suggéré')).toBeVisible();
  await expect(form.getByText(/\d+,\d{2}.*\$/).first()).toBeVisible();
  await amount.fill('1000,00');
  await form.locator('button[type=submit]').click();
  await expect(amount).toHaveAttribute('aria-invalid', 'true');
  await expect(form.getByText('Le montant dépasse le remboursement conseillé.')).toBeVisible();
});

test('B3 · un remboursement sans date explique le refus et n’envoie rien', async ({ page }, testInfo) => {
  await login(page, 'alex@example.invalid');
  const requests = [];
  await page.route('https://worker.invalid/groups/famille/settlements', async route => {
    const body = JSON.parse(route.request().postData());
    requests.push(body);
    await route.fulfill({ status: 201, json: { settlementId: body.idempotencyKey } });
  });
  await page.goto(testInfo.project.name === 'desktop' ? '/balances' : '/balances?view=form');
  const form = page.locator('app-settlement-form');
  await form.locator('#settlement-recipient').click();
  await expect(form.getByRole('option')).toHaveCount(2);
  await form.getByRole('option').last().click();
  await form.locator('[name=settlementAmount]').fill('2,50');
  const date = form.locator('[name=settlementDate]');
  await date.fill('');
  await form.locator('button[type=submit]').click();
  await expect(date).toHaveAttribute('aria-invalid', 'true');
  await expect(date).toHaveAttribute('aria-describedby', 'settlement-date-error');
  await expect(form.getByText('Choisissez une date valide.')).toBeVisible();
  await expect(date).toBeFocused();
  await expect(form.locator('[name=settlementAmount]')).toHaveValue('2,50');
  expect(requests).toEqual([]);
  await date.fill('2026-11-20');
  await expect(form.getByText('Choisissez une date valide.')).toHaveCount(0);
  await form.locator('button[type=submit]').click();
  await expect.poll(() => requests.length).toBe(1);
  expect(requests[0]).toMatchObject({ date: '2026-11-20', amountMinor: 250 });
});

test('B4 · un remboursement partiel actualise les soldes, le dashboard et l’historique', async ({ page }, testInfo) => {
  const groupId = `repayment-${crypto.randomUUID()}`;
  const id = `ui-repayment-${crypto.randomUUID()}`;
  const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  const root = `http://${firestoreHost}/v1/projects/${projectId}/databases/(default)/documents/`;
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer owner' };
  const auth = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=demo';
  const userIds = await Promise.all([email, 'alex@example.invalid'].map(async address => {
    const response = await fetch(auth, { method: 'POST', headers, body: JSON.stringify({ email: address, password, returnSecureToken: true }) });
    expect(response.ok).toBeTruthy();
    return (await response.json()).localId;
  }));
  const [ownerId, debtorId] = userIds;
  const document = `${root}groups/${groupId}/settlements/${id}`;
  const secondDocument = `${root}groups/${groupId}/settlements/${id}-second`;
  const expense = `${root}groups/${groupId}/expenses/repas`;
  const fixturePaths = [
    `groups/${groupId}`, `groups/${groupId}/members/${ownerId}`, `groups/${groupId}/members/${debtorId}`,
    `users/${ownerId}/groupMemberships/${groupId}`, `users/${debtorId}/groupMemberships/${groupId}`,
    `groups/${groupId}/expenses/repas`,
  ];
  const fields = value => Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, { stringValue: entry }]));
  const write = async (path, body) => {
    const response = await fetch(root + path, { method: 'PATCH', headers, body: JSON.stringify({ fields: body }) });
    expect(response.ok, await response.text()).toBeTruthy();
  };
  await write(fixturePaths[0], fields({ name: 'Groupe remboursement', currencyCode: 'CAD', ownerId, status: 'active' }));
  await write(fixturePaths[1], fields({ status: 'active', role: 'owner', displayName: 'Camille' }));
  await write(fixturePaths[2], fields({ status: 'active', role: 'member', displayName: 'Alex' }));
  await write(fixturePaths[3], fields({ groupId, status: 'active' }));
  await write(fixturePaths[4], fields({ groupId, status: 'active' }));
  const allocation = (userId, amountMinor) => ({ mapValue: { fields: { userId: { stringValue: userId }, amountMinor: { integerValue: String(amountMinor) } } } });
  await write(fixturePaths[5], { ...fields({ createdBy: ownerId, date: '2026-11-19', description: 'Repas de remboursement', currency: 'CAD', categoryId: 'restaurant' }),
    amountMinor: { integerValue: '1001' }, payments: { arrayValue: { values: [allocation(ownerId, 1001)] } },
    allocations: { arrayValue: { values: [allocation(ownerId, 501), allocation(debtorId, 500)] } },
  });
  let writes = 0;
  await page.route(`https://worker.invalid/groups/${groupId}/settlements`, async route => {
    if (route.request().method() !== 'POST') return route.abort();
    const body = route.request().postDataJSON();
    writes++;
    const saved = await fetch(document, { method: 'PATCH', headers, body: JSON.stringify({ fields: {
      date: { stringValue: body.date }, currency: { stringValue: body.currency }, amountMinor: { integerValue: String(body.amountMinor) },
      fromUserId: { stringValue: body.fromUserId }, toUserId: { stringValue: body.toUserId },
    } }) });
    expect(saved.ok).toBeTruthy();
    await route.fulfill({ status: 201, json: { settlementId: id } });
  });
  try {
    await login(page, 'alex@example.invalid');
    await selectHeaderGroup(page, groupId, 'Groupe remboursement · CAD');
    await expectHeaderGroup(page, groupId, 'Groupe remboursement · CAD');
    await page.goto(testInfo.project.name === 'desktop' ? '/balances' : '/balances?view=form');
    const form = page.locator('app-settlement-form');
    await form.locator('#settlement-recipient').click();
    await expect(form.getByRole('option')).toHaveCount(2);
    await form.getByRole('option').last().click();
    await form.locator('[name=settlementAmount]').fill('2,50');
    await form.getByRole('button', { name: 'Enregistrer le remboursement' }).click();
    if (testInfo.project.name === 'desktop') {
      await expect(form.getByText('Remboursement enregistré.')).toBeVisible();
      await expect(form.locator('app-ui-alert span.min-w-0')).toHaveText('Remboursement enregistré.');
      const feedback = form.locator('app-ui-alert').last();
      const submit = form.getByRole('button', { name: 'Enregistrer le remboursement' });
      const feedbackBottom = await feedback.evaluate(element => element.getBoundingClientRect().bottom);
      const submitTop = await submit.evaluate(element => element.getBoundingClientRect().top);
      expect(submitTop - feedbackBottom).toBeGreaterThanOrEqual(12);
      expect(submitTop - feedbackBottom).toBeLessThanOrEqual(24);
    } else await expect(page.getByRole('dialog', { name: 'Déclarer un remboursement' })).toBeHidden();
    if (process.env.PR6_CAPTURE_DIR) {
      await mkdir(process.env.PR6_CAPTURE_DIR, { recursive: true });
      await page.screenshot({ path: join(process.env.PR6_CAPTURE_DIR, `repayment-confirmed-${testInfo.project.name}.png`), fullPage: true });
    }
    expect(writes).toBe(1);
    await expect(page.locator('app-balance-summary .balance-metrics app-ui-metric-card').last()).toContainText('2,50');
    await expect(page.locator('app-settlement-history')).toContainText('2,50');
    if (process.env.PR6_CAPTURE_DIR) {
      await mkdir(process.env.PR6_CAPTURE_DIR, { recursive: true });
      await page.screenshot({ path: join(process.env.PR6_CAPTURE_DIR, `balances-after-repayment-${testInfo.project.name}.png`), fullPage: true });
    }
    if (testInfo.project.name !== 'desktop') await openRepaymentViaQuickMenu(page);
    if (testInfo.project.name !== 'desktop') {
      await form.locator('#settlement-recipient').click();
      await expect(form.getByRole('option')).toHaveCount(2);
      await form.getByRole('option').last().click();
    }
    await form.locator('[name=settlementAmount]').fill('4,00');
    await form.getByRole('button', { name: 'Enregistrer le remboursement' }).click();
    await expect(form.getByText('Le montant dépasse le remboursement conseillé.')).toBeVisible();
    expect(writes).toBe(1);
    if (testInfo.project.name !== 'desktop') await page.getByRole('dialog', { name: 'Déclarer un remboursement' }).getByRole('button', { name: 'Fermer la fenêtre' }).click();
    await expect(page.locator('app-balance-summary .balance-metrics app-ui-metric-card').last()).toContainText('2,50');
    await expect(page.locator('app-settlement-history')).toContainText('2,50');
    await page.goto('/dashboard');
    await expect(page.locator('main')).toContainText('2,50');
    const second = await fetch(secondDocument, { method: 'PATCH', headers, body: JSON.stringify({ fields: {
      date: { stringValue: '2026-11-18' }, currency: { stringValue: 'CAD' }, amountMinor: { integerValue: '100' },
      fromUserId: { stringValue: debtorId }, toUserId: { stringValue: ownerId },
    } }) });
    expect(second.ok).toBeTruthy();
    await page.goto('/balances');
    const historyRows = page.locator('app-settlement-history li');
    await expect(historyRows).toHaveCount(2);
    expect(await historyRows.first().evaluate(element => getComputedStyle(element).borderBottomWidth)).toBe('1px');
    expect(await historyRows.last().evaluate(element => getComputedStyle(element).borderBottomWidth)).toBe('0px');
    if (process.env.PR6_CAPTURE_DIR) {
      await page.screenshot({ path: join(process.env.PR6_CAPTURE_DIR, `balances-history-${testInfo.project.name}.png`), fullPage: true });
      if (testInfo.project.name !== 'desktop') await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.locator('app-settlement-history').screenshot({ path: join(process.env.PR6_CAPTURE_DIR, `history-list-${testInfo.project.name}.png`) });
    }
  } finally {
    await fetch(secondDocument, { method: 'DELETE', headers });
    await fetch(document, { method: 'DELETE', headers });
    for (const path of fixturePaths.reverse()) await fetch(root + path, { method: 'DELETE', headers });
  }
});
