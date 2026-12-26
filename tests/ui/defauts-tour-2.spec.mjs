import { test, expect, login } from './fixtures.mjs';
import { selectHeaderGroup } from './header-picker.mjs';
import { password, projectId } from './seed.mjs';

const width = page => page.viewportSize()?.width ?? 0;
const fictionalToken = 'b'.repeat(43);
const firestoreHost = () => process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer owner' };

async function document(path, values) {
  const encode = value => typeof value === 'number' ? { integerValue: String(value) }
    : typeof value === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([name, item]) => [name, encode(item)])) } } : { stringValue: value };
  const fields = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, encode(value)]));
  const response = await fetch(`http://${firestoreHost()}/v1/projects/${projectId}/databases/(default)/documents/${path}`,
    { method: 'PATCH', headers, body: JSON.stringify({ fields }) });
  expect(response.ok).toBe(true);
}

async function account(prefix, emailVerified = true) {
  const address = `${prefix}-${crypto.randomUUID()}@example.invalid`;
  const auth = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
  const created = await fetch(`${auth}/accounts:signUp?key=demo`, { method: 'POST', headers, body: JSON.stringify({ email: address, password }) });
  const { localId } = await created.json();
  if (emailVerified) await fetch(`${auth}/accounts:update?key=demo`, { method: 'POST', headers, body: JSON.stringify({ localId, emailVerified: true }) });
  return { address, localId };
}

async function ownedGroup(localId, name, status = 'active', otherId = '') {
  const id = `tour2-${crypto.randomUUID()}`;
  await document(`groups/${id}`, { name, currencyCode: 'CAD', ownerId: localId, status });
  await document(`groups/${id}/members/${localId}`, { status: 'active', role: 'owner' });
  if (otherId) await document(`groups/${id}/members/${otherId}`, { status: 'active', role: 'member' });
  await document(`users/${localId}/groupMemberships/${id}`, { status: 'active', groupId: id });
  return id;
}

async function signIn(page, address) {
  await page.goto('/login');
  await page.locator('#login-email').fill(address);
  await page.locator('#login-password').fill(password);
  await page.locator('form button[type=submit]').click();
}

test('D1 · le lien d’une dépense absente l’explique', async ({ page }) => {
  await login(page);
  await page.goto('/expenses?group=famille&expense=inconnue');
  await expect(page.getByText('Cette dépense est introuvable ou a été supprimée.')).toBeVisible();
});

test('D3 · changer de groupe quitte la dépense de l’ancien groupe', async ({ page }) => {
  test.skip(width(page) < 1280, 'Le formulaire reste ouvert à côté de la liste sur ordinateur');
  await login(page);
  await page.goto('/expenses');
  await page.locator('#expense-repas summary').click();
  const form = page.locator('app-expense-form');
  await expect(form.locator('[name=description]')).toHaveValue('Repas de recette');
  await selectHeaderGroup(page, 'voyage');
  await expect(page.locator('#header-group')).toContainText('Voyage recette');
  await expect(form.locator('section[aria-label="Modifier la dépense"]')).toHaveCount(0);
});

test('D3 · le payeur se corrige aussi sur téléphone', async ({ page }) => {
  test.skip(width(page) >= 1024, 'Panneau mobile');
  await login(page);
  await page.goto('/expenses');
  await page.locator('#expense-repas summary').click();
  const form = page.locator('app-expense-form');
  await expect(form.locator('[name=mobileDescription]')).toHaveValue('Repas de recette');
  await form.getByText('Modifier le paiement').click();
  await expect(form.locator('#expense-payer')).toBeVisible();
  await form.locator('[name=multiplePayers]').check();
  const paid = form.getByRole('textbox', { name: /Paiement de/ }).first();
  await paid.fill('9,00');
  await form.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await expect(form.locator('#payment-error')).toBeVisible();
  // Corriger le montant ne doit pas replier la section sous le curseur.
  await paid.fill('10,01');
  await expect(form.locator('#payment-error')).toHaveCount(0);
  await expect(paid).toBeVisible();
  await expect(paid).toBeFocused();
});

test('D3 · un reçu refusé ne fait pas croire que la dépense est perdue', async ({ page }) => {
  await login(page);
  let changes = 0;
  await page.route('https://worker.invalid/groups/famille/expenses/repas', route => { changes++; return route.fulfill({ status: 204 }); });
  await page.goto('/expenses');
  await page.locator('#expense-repas summary').click();
  const form = page.locator('app-expense-form');
  await form.getByRole('button', { name: 'Ajouter un reçu' }).click();
  await page.evaluate(() => { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 40; window.ticket = canvas.toDataURL('image/png').split(',')[1]; });
  const png = Buffer.from(await page.evaluate(() => window.ticket), 'base64');
  await form.locator('input[type=file]:not([capture])').setInputFiles({ name: 'ticket.png', mimeType: 'image/png', buffer: png });
  await expect(form.getByText('ticket.png')).toBeVisible();
  await form.getByRole('button', { name: 'Retour' }).click();
  await form.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await expect(form.getByText('La dépense est enregistrée, mais pas son reçu.').first()).toBeVisible();
  expect(changes).toBe(1);
});

test('B2 · une dette abandonnée ne préremplit pas le remboursement suivant', async ({ page }) => {
  test.skip(width(page) >= 1024, 'Popup mobile');
  await login(page, 'alex@example.invalid');
  await page.goto('/balances');
  await page.locator('app-balance-summary').getByRole('button').filter({ hasText: /5,00/ }).first().click();
  const popup = page.getByRole('dialog', { name: 'Déclarer un remboursement' });
  await expect(popup.locator('[name=settlementAmount]')).toHaveValue('5,00');
  await popup.getByRole('button', { name: 'Fermer la fenêtre' }).click();
  await page.getByRole('button', { name: 'Actions rapides' }).click();
  await page.getByRole('link', { name: 'Rembourser une dette' }).click();
  await expect(popup).toBeVisible();
  await expect(popup.locator('[name=settlementAmount]')).toHaveValue('');
});

test('A3 · sans réseau, l’accueil ne propose pas de créer un premier groupe et se recharge au retour', async ({ page }) => {
  await login(page);
  const firestore = url => url.host === firestoreHost();
  await page.route(firestore, route => route.abort());
  await page.reload();
  const unavailable = page.getByText('Liste des groupes indisponible.').first();
  await expect(unavailable).toBeVisible({ timeout: 20_000 });
  // Visible ne suffit pas : l'en-tête flottant de l'accueil pouvait recouvrir le message.
  const message = await unavailable.boundingBox();
  const picker = await page.locator('header').getByText('Aucun groupe disponible.').first().boundingBox();
  expect(message.y).toBeGreaterThan(picker.y + picker.height);
  await expect(page.getByText(/premier groupe/i)).toHaveCount(0);
  await page.unroute(firestore);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.locator('#header-group')).toContainText('Famille recette', { timeout: 20_000 });
});

test('G1 · un lien vers un groupe ne s’impose plus après un autre choix', async ({ page }) => {
  test.skip(width(page) < 1024, 'Paramètres en onglets sur ordinateur');
  await login(page);
  await page.route('https://worker.invalid/groups/famille/metadata', route => route.fulfill({ json: {} }));
  await page.goto('/groups?group=voyage&view=detail');
  await expect(page.locator('#group-detail')).toContainText('Voyage recette');
  await selectHeaderGroup(page, 'famille');
  await expect(page.locator('#group-detail')).toContainText('Famille recette');
  // Enregistrer relit la liste des groupes.
  await page.locator('app-ui-section-navigation').getByRole('button', { name: 'Paramètres' }).click();
  const panel = page.locator('app-group-metadata-panel');
  await panel.locator('#metadata-description').fill('Description fictive');
  await panel.getByRole('button', { name: /Enregistrer/ }).click();
  await expect(panel.getByText('Groupe mis à jour.')).toBeVisible();
  await page.waitForTimeout(1_000);
  await expect(page.locator('#header-group')).toContainText('Famille recette');
  await expect(page.locator('#group-detail')).toContainText('Famille recette');
});

test('P1 · sans nom enregistré, les préférences demandent ce nom et s’enregistrent', async ({ page }) => {
  const { address } = await account('sans-nom');
  await signIn(page, address);
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto('/account/preferences');
  const panel = page.locator('app-profile-panel');
  await panel.locator('#profile-name').fill('Personne fictive');
  await panel.getByRole('button', { name: /Enregistrer/ }).click();
  await expect(panel.getByText('Profil enregistré.')).toBeVisible();
  await expect(panel.locator('#profile-name')).toHaveCount(0);
});

test('P1 · une longue liste se filtre et se choisit au clavier', async ({ page }) => {
  test.skip(width(page) < 1024, 'Parcours au clavier');
  await login(page);
  await page.goto('/account/preferences');
  const zone = page.locator('#profile-zone');
  await zone.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#profile-zone-listbox')).toBeVisible();
  await page.keyboard.type('Asia/T');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.type('okyo');
  await page.keyboard.press('Enter');
  await expect(page.locator('#profile-zone-listbox')).toHaveCount(0);
  await expect(zone).toContainText('Asia/Tokyo');
  await expect(zone).toBeFocused();
});

test('H1 · la recherche trouve un participant d’un autre groupe et suit le groupe choisi', async ({ page }) => {
  test.skip(width(page) < 640);
  await page.route('https://worker.invalid/groups/voyage/member-profiles', route => route.fulfill({ json: { members: [{ userId: 'emma', displayName: 'Emma Exemple' }] } }));
  await login(page);
  const search = page.locator('#global-expense-search');
  const results = page.locator('#global-expense-results');
  await search.fill('Emma');
  await expect(results.locator('details').nth(2)).toContainText('Emma Exemple');
  await expect(results.locator('details').nth(2)).toContainText('Voyage recette');
  await search.fill('Repas');
  await expect(results.getByRole('button', { name: /Repas de recette/ })).toBeVisible();
  await selectHeaderGroup(page, 'voyage');
  await expect(page.locator('#header-group')).toContainText('Voyage recette');
  await expect(search).toHaveValue('');
  await search.fill('Repas');
  await expect(results.locator('details').first()).toContainText('Dépenses (0)');
});

test('I1 · une panne passagère garde l’invitation et propose de réessayer', async ({ page }) => {
  await login(page);
  let status = 503;
  await page.route('https://worker.invalid/qr-invitations/preview', route => status === 200
    ? route.fulfill({ json: { groupName: 'Groupe invité', currency: 'CAD', expiresAt: '2099-01-01T12:00:00Z' } })
    : route.fulfill({ status, json: { error: 'provider_quota_exceeded' } }));
  await page.goto(`/join#invite=${fictionalToken}`);
  const card = page.locator('app-invite-acceptance-card');
  await expect(card.getByText(/Votre invitation reste valable/)).toBeVisible();
  status = 200;
  await card.getByRole('button', { name: 'Réessayer' }).click();
  await expect(card.getByRole('heading', { name: 'Groupe invité' })).toBeVisible();
});

test('A1 · vérifier trop tôt son adresse donne une explication', async ({ page }) => {
  const { address } = await account('non-verifie', false);
  await signIn(page, address);
  await page.getByRole('button', { name: /J’ai confirmé mon adresse/ }).click();
  await expect(page.getByText(/Votre adresse n’est pas encore confirmée/)).toBeVisible();
});

test('M1 · un import interrompu reprend seulement les lignes manquantes', async ({ page }) => {
  const { address, localId } = await account('import');
  const { localId: otherId } = await account('import-membre');
  const groupId = await ownedGroup(localId, 'Groupe importé', 'active', otherId);
  await ownedGroup(localId, 'Groupe archivé', 'archived');
  await page.route(`https://worker.invalid/groups/${groupId}/member-profiles`, route => route.fulfill({ json: { members: [{ userId: otherId, displayName: 'Emma Exemple' }] } }));
  const sent = [];
  let refuse = true;
  await page.route(`https://worker.invalid/groups/${groupId}/imports`, async route => {
    const { batchId, records } = route.request().postDataJSON();
    if (sent.length && refuse) return route.fulfill({ status: 503, json: { error: 'provider_quota_exceeded' } });
    sent.push(records.map(record => record.sourceId));
    for (const record of records) await document(`groups/${groupId}/importedRecords/${record.sourceId}`, { ...record, status: 'active' });
    return route.fulfill({ status: 201, json: { batchId, recordCount: records.length } });
  });
  await signIn(page, address);
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto('/account/data?view=import');
  const panel = page.locator('app-import-panel');
  await panel.locator('#importGroup').click();
  await expect(panel.getByRole('option', { name: /Groupe archivé/ })).toHaveCount(0);
  await panel.getByRole('option', { name: /Groupe importé/ }).click();
  const rows = Array.from({ length: 11 }, (_, index) => `ligne-${index},Vacances 2026,2026-11-16,Repas ${index},100,CAD,0.50,-0.50`);
  const csv = ['Source ID,Group ID,Date,Description,Amount Minor,Currency,Moi,Emma', ...rows, ',,,,,,,'].join('\n');
  await panel.locator('input[type=file]').setInputFiles({ name: 'fixture.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  for (const [index, balance, member] of [[0, '5,50', 'Moi'], [1, '-5,50', 'Emma Exemple']]) {
    await panel.getByRole('checkbox').nth(index).check();
    await panel.locator(`#import-member-${index}`).click();
    await panel.getByRole('option', { name: member }).click();
    await panel.getByPlaceholder('0.00').nth(index).fill(balance);
  }
  await panel.getByRole('button', { name: /Préparer/ }).click();
  const save = panel.getByRole('button', { name: /Importer les lignes/ });
  await expect(save).toBeEnabled();
  await save.click();
  await expect(panel.locator('#importFeedback')).toContainText('Import interrompu');
  refuse = false;
  await expect(panel.getByText('Lignes déjà importées dans ce groupe, ignorées : 10')).toBeVisible();
  await save.click();
  await expect(panel.locator('#importFeedback')).not.toContainText('Import interrompu');
  expect(sent.map(batch => batch.length)).toEqual([10, 1]);
  expect(new Set(sent.flat()).size).toBe(11);
  // Une ligne corrigée depuis son import n'est pas ignorée en silence.
  const corrected = csv.replace('Repas 0,100', 'Repas 0,900').replace(',,,,,,,', 'ligne-11,Vacances 2026,2026-11-17,Repas 11,100,CAD,0.50,-0.50');
  await panel.locator('input[type=file]').setInputFiles({ name: 'fixture.csv', mimeType: 'text/csv', buffer: Buffer.from(corrected) });
  for (const [index, balance] of [[0, '6,00'], [1, '-6,00']]) {
    if (!await panel.getByRole('checkbox').nth(index).isChecked()) await panel.getByRole('checkbox').nth(index).check();
    await panel.getByPlaceholder('0.00').nth(index).fill(balance);
  }
  await panel.getByRole('button', { name: /Préparer/ }).click();
  await expect(panel.getByText('Lignes déjà importées dans ce groupe, ignorées : 11')).toBeVisible();
  await expect(panel.getByText(/Déjà importées avec un contenu différent.*ligne-0/)).toBeVisible();
  await expect(save).toBeDisabled();
});
