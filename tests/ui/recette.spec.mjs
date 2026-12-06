import { test, expect, login } from './fixtures.mjs';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

test('A1/A2 · validation de la connexion et protection des liens privés', async ({ page }) => {
  for (const route of ['dashboard', 'groups', 'expenses', 'statistics', 'account']) {
    await page.goto('/' + route);
    await expect(page).toHaveURL(/\/login$/);
  }
  await page.locator('form button[type=submit]').click();
  await expect(page.locator('#login-email')).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#login-email-error')).toBeVisible();
  await page.getByRole('button', { name: 'Mot de passe oublié' }).click();
  await expect(page.locator('#login-password')).toHaveCount(0);
});

test('I1 · une invitation incomplète ne déclenche aucune adhésion', async ({ page }) => {
  const mutations = [];
  page.on('request', r => { if (r.method() === 'POST' && r.url().includes('worker.invalid')) mutations.push(r.url()); });
  await page.goto('/join#invite=abc');
  await expect(page).toHaveURL(/\/join$/);
  await expect(page.getByText(/lien d’invitation n’est pas valide/i)).toBeVisible();
  await expect(page.locator('#login-email')).toHaveCount(0);
  expect(mutations).toEqual([]);
});

test('H1/G1/D3/S1/P1 · session persistante et pages du groupe', async ({ page }) => {
  await login(page);
  for (const [route, selector] of [
    ['groups', 'app-ui-group-card'], ['expenses', 'app-expense-history'],
    ['statistics', 'app-statistics-summary'], ['account/profile', 'app-profile-panel'],
  ]) {
    await page.goto('/' + route);
    await expect(page.locator(selector).first()).toBeVisible();
    await expect(page).toHaveURL(new RegExp('/' + route + '$'));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await page.goto('/account/data?view=export');
  await expect(page.locator('app-export-panel')).toBeVisible();
  await page.goto('/account/data?view=restore');
  await expect(page.locator('app-restore-panel')).toBeVisible();
});

test('D2 · à 99 %, effacer les parts et bloquer la création', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1280, 'Ce scénario cible le calculateur détaillé du formulaire desktop');
  await login(page);
  await page.goto('/expenses?action=add');
  const form = page.locator('app-expense-form');
  await form.locator('[name=description]').fill('Dîner fictif');
  await form.locator('[name=amount]').fill('10.01');
  await form.getByRole('button', { name: 'Modifier les parts' }).click();
  await form.locator('#expense-split-mode').click();
  await form.getByRole('option', { name: /Pourcentages/ }).click();
  const participants = form.getByRole('checkbox', { name: /^(Moi|Autre membre)/ });
  await expect(participants).toHaveCount(2);
  for (const box of await participants.all()) await box.check();
  const weights = form.locator('input[placeholder="%"]');
  await weights.nth(0).fill('40');
  await weights.nth(1).fill('60');
  await form.getByRole('button', { name: /Calculer les parts/ }).click();
  const preview = form.getByRole('list', { name: /Parts calculées/ });
  await expect(preview).toBeVisible();
  await weights.nth(1).fill('59');
  await expect(preview).toBeHidden();
  await expect(form.getByRole('region', { name: 'Répartition proposée' })).toContainText('Les montants seront affichés');
  await expect(form.getByRole('region', { name: 'Répartition proposée' })).toContainText('Montant à préciser');
  const writes = [];
  page.on('request', req => { if (req.url().endsWith('/expenses') && req.method() === 'POST') writes.push(req.url()); });
  await form.getByRole('button', { name: /Enregistrer la dépense/ }).click();
  await expect(form.getByText(/totaliser 100/)).toBeVisible();
  expect(writes).toEqual([]);
});

test('D1 · une date vide reste dans le formulaire et ne déclenche aucune création', async ({ page }, testInfo) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1280, 'La date est automatiquement renseignée dans le panneau mobile');
  await login(page);
  await page.goto('/expenses?action=add');
  const form = page.locator('app-expense-form');
  await form.locator('[name=description]').fill('Dîner fictif');
  await form.locator('[name=amount]').fill('10.01');
  const date = form.locator('[name=date]');
  await date.fill('');
  const creates = [];
  page.on('request', request => {
    if (request.method() === 'POST' && /\/groups\/[^/]+\/expenses$/.test(new URL(request.url()).pathname)) creates.push(request.url());
  });
  await form.locator('button[type=submit]').click();
  await expect(date).toHaveAttribute('aria-invalid', 'true');
  await expect(date).toHaveAttribute('aria-describedby', 'expense-date-error');
  await expect(form.locator('#expense-date-error')).toBeVisible();
  await expect(date).toBeFocused();
  await expect(form.locator('[name=description]')).toHaveValue('Dîner fictif');
  expect(creates).toEqual([]);
  if (process.env.PR_UI_CAPTURE_DIR && ['mobile', 'desktop'].includes(testInfo.project.name)) {
    mkdirSync(process.env.PR_UI_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `expense-date-${testInfo.project.name}.png`), fullPage: true });
  }
});

test('U1 · la galerie de développement est accessible directement', async ({ page }) => {
  await page.goto('/ui/components');
  await expect(page.locator('h1').first()).toBeVisible();
  await expect(page).toHaveURL(/\/ui\/components$/);
});

test('G1 · le formulaire présente icônes, couleurs et devise', async ({ page }) => {
  await login(page);
  await page.goto('/groups');
  if (page.viewportSize().width < 1024) {
    await page.getByRole('button', { name: 'Actions rapides' }).click();
    await page.getByRole('link', { name: 'Créer un groupe' }).click();
  } else await page.getByRole('button', { name: 'Créer un groupe' }).filter({ visible: true }).first().click();
  const currency = page.locator('#group-currency');
  await expect(currency.locator('img[src="/flags/ca.svg"]')).toBeVisible();
  await currency.click();
  await page.getByRole('searchbox', { name: 'Rechercher', exact: true }).fill('AED');
  const aed = page.getByRole('option', { name: /AED/ });
  await expect(aed.locator('img[src="/flags/ae.svg"]')).toBeVisible();
  await aed.click();
  await expect(currency.locator('img[src="/flags/ae.svg"]')).toBeVisible();
  for (const [id, label, visual] of [
    ['group-icon', 'Panier', 'svg'], ['group-color', 'Sarcelle', 'span.rounded-full'],
  ]) {
    await page.locator('#' + id).click();
    const option = page.getByRole('option', { name: label, exact: true });
    await expect(option.locator(visual).first()).toBeVisible();
    await option.click();
    await expect(page.locator('#' + id)).toContainText(label);
  }
});

test('G1 · le formulaire de groupe ne déborde pas sur un petit mobile', async ({ page }) => {
  await login(page);
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/groups');
  await page.getByRole('button', { name: 'Actions rapides' }).click();
  await page.getByRole('link', { name: 'Créer un groupe' }).click();
  await expect(page.locator('input[name=groupName]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('D3 · période inversée puis journée inclusive dans l’historique', async ({ page }) => {
  await login(page);
  await page.goto('/expenses');
  const history = page.locator('app-expense-history');
  await history.locator('details summary').first().click();
  const dates = history.locator('input[type=date]');
  await dates.first().fill('2026-11-20');
  await dates.last().fill('2026-11-19');
  const error = history.getByRole('alert');
  await expect(error).toBeVisible();
  for (const date of await dates.all()) {
    await expect(date).toHaveAttribute('aria-invalid', 'true');
    await expect(date).toHaveAttribute('aria-describedby', await error.getAttribute('id'));
  }
  await dates.first().fill('2026-11-19');
  await expect(error).toBeHidden();
});

test('S1 · annuler la période au clavier rend le focus au déclencheur', async ({ page }) => {
  await login(page);
  await page.goto('/statistics');
  const panel = page.locator('app-statistics-summary');
  await expect(panel.locator('#statisticsGroup')).toHaveCount(0);
  const trigger = panel.locator('[aria-haspopup=dialog]');
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('M3 · une archive illisible est refusée avant envoi', async ({ page }) => {
  await page.route('https://worker.invalid/groups/*/receipt-upload-jobs/cleanup', route =>
    route.fulfill({ status: 200, json: { pending: 0, receiptUploadJobs: { uploading: 0, cleanupPending: 0, more: false } } }));
  await login(page);
  await page.goto('/account/data?view=restore');
  const panel = page.locator('app-restore-panel');
  const file = panel.locator('input[type=file]');
  await file.setInputFiles({ name: 'fixture.zip', mimeType: 'application/zip', buffer: Buffer.from('invalide') });
  const requests = [];
  page.on('request', r => { if (r.url().endsWith('/backup/preview')) requests.push(r.url()); });
  await expect(panel.locator('#restoreGroup')).toHaveCount(0);
  await expect(file).toHaveAttribute('aria-invalid', 'true');
  await expect(file).toBeFocused();
  expect(requests).toEqual([]);
});



test('M1 · refuser un CSV EUR dans le groupe CAD', async ({ page }) => {
  await login(page);
  await page.goto('/account/data?view=import');
  const panel = page.locator('app-import-panel');
  await panel.locator('#importGroup').click();
  await panel.getByRole('option', { name: /Famille recette/ }).click();
  const csv = [
    'Date,Description,Catégorie,Coût,Devise,Alex Exemple,Camille Exemple',
    '2026-11-19,Dîner,Restaurant,12.00,EUR,6,-6',
    '2026-11-19,Solde total,Total, ,EUR,6,-6',
  ].join('\n');
  await panel.locator('input[type=file]').setInputFiles({ name: 'fixture.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await panel.locator('[name=nativeSourceGroup]').fill('source-fictive');
  for (const i of [0, 1]) {
    await panel.locator('#native-member-' + i).click();
    await panel.getByRole('option').nth(i + 1).click();
  }
  await panel.getByRole('button', { name: /Préparer/ }).click();
  await expect(panel.locator('#importFeedback')).toContainText(/devise/i);
  await expect(panel.getByRole('button', { name: /Importer les lignes/, disabled: false })).toHaveCount(0);
});

for (const locale of ['en', 'ja']) {
  test.describe(locale, () => {
    test.use({ locale });
    test('navigation traduite sur les cinq pages privées', async ({ page }) => {
      await login(page);
      for (const path of ['dashboard', 'groups', 'expenses', 'statistics', 'account/profile']) {
        await page.goto('/' + path);
        await expect(page.locator(({ dashboard: 'app-ui-group-card', groups: 'app-ui-group-card', expenses: 'app-expense-history', statistics: 'app-statistics-summary', 'account/profile': 'app-profile-panel' })[path]).filter({ visible: true }).first()).toBeVisible();
        await expect(page).toHaveURL(new RegExp('/' + path + '$'));
        await expect(page.locator('html')).toHaveAttribute('lang', locale);
      }
    });
  });
}

test('R1/D3 · détail du repas, reçu invalide et annulation de suppression', async ({ page }) => {
  await login(page);
  await page.goto('/expenses');
  const history = page.locator('app-expense-history');
  await history.getByText('Repas de recette', { exact: true }).click();
  const receipt = history.locator('app-receipt-panel');
  const receiptFile = receipt.locator('input[type=file]').first();
  await expect(receiptFile).toBeEnabled();
  const pngBuffer = Buffer.from((await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2;
    canvas.getContext('2d').fillRect(0, 0, 2, 2);
    return canvas.toDataURL('image/png');
  })).split(',')[1], 'base64');
  await receiptFile.setInputFiles({
    name: 'texte.txt', mimeType: 'text/plain', buffer: Buffer.from('texte'),
  });
  await expect(receipt.getByRole('alert')).toBeVisible();
  await receiptFile.setInputFiles({
    name: 'recu-fictif.png', mimeType: 'image/png',
    buffer: pngBuffer,
  });
  await expect(receipt.getByRole('region', { name: 'Aperçu du reçu avant envoi' })).toBeVisible();
  await receipt.getByRole('button', { name: 'Annuler' }).click();
  await expect(receipt.getByRole('region', { name: 'Aperçu du reçu avant envoi' })).toHaveCount(0);
  let uploadAttempts = 0;
  await page.route('https://worker.invalid/groups/*/expenses/*/attachments', route => {
    if (route.request().method() !== 'POST') return route.continue();
    uploadAttempts++;
    return route.fulfill({ status: uploadAttempts === 1 ? 503 : 201, json: {} });
  });
  await receiptFile.setInputFiles({
    name: 'recu-fictif.png', mimeType: 'image/png',
    buffer: pngBuffer,
  });
  await receipt.getByRole('button', { name: 'Envoyer ce reçu' }).click();
  await expect(receipt.getByRole('region', { name: 'Aperçu du reçu avant envoi' })).toBeVisible();
  await expect(receipt.getByRole('alert')).toContainText('Reçus désactivés');
  await receipt.getByRole('button', { name: 'Envoyer ce reçu' }).click();
  await expect(receipt.getByText('Reçu ajouté.')).toBeVisible();
  await expect(receipt.getByRole('region', { name: 'Aperçu du reçu avant envoi' })).toHaveCount(0);
  expect(uploadAttempts).toBe(2);
  await history.getByRole('button', { name: /Supprimer/ }).first().click();
  await history.getByRole('button', { name: /Annuler/ }).click();
  await expect(history.getByText('Repas de recette')).toBeVisible();
});

test('S2 · refuser le remboursement de zéro et identifier le champ en erreur', async ({ page }) => {
  await login(page);
  await page.goto('/balances?view=form');
  const form = page.locator('app-settlement-form');
  await expect(form.locator('#settlementGroup')).toHaveCount(0);
  await form.locator('#settlement-recipient').click();
  await expect(form.getByRole('option')).toHaveCount(2);
  await form.getByRole('option').last().click();
  const amount = form.locator('[name=settlementAmount]');
  await amount.fill('0');
  await form.locator('button[type=submit]').click();
  await expect(amount).toHaveAttribute('aria-invalid', 'true');
  await expect(form.locator('#settlement-amount-error')).toBeVisible();
});

test('C1 · prévisualiser une catégorie et refuser un nom vide', async ({ page }) => {
  await login(page);
  await page.goto('/groups');
  await page.locator('app-ui-group-card').filter({ hasText: 'Famille recette' }).first().click();
  await page.getByRole('tab', { name: 'Catégories' }).click();
  const panel = page.locator('app-category-manager');
  await panel.locator('#categoryGroup').click();
  await panel.getByRole('option', { name: /Famille recette/ }).click();
  const create = panel.getByRole('button', { name: /Créer la catégorie|Créer une catégorie/ });
  await expect(create).toBeDisabled();
  await panel.locator('[name=categoryName]').fill('Sortie vélo');
  await expect(panel.getByText(/Sortie vélo/)).toBeVisible();
  await expect(create).toBeEnabled();
});

test('A2 · après déconnexion, Retour puis une URL privée restent sur la connexion', async ({ page }) => {
  await login(page);
  await page.goto('/account/security');
  await page.locator('main').getByRole('button', { name: 'Déconnexion', exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goBack({ waitUntil: 'commit' });
  await expect(page.locator('#login-password')).toHaveValue('');
  await page.goto('/expenses');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.locator('app-expense-history')).toHaveCount(0);
});

test('M2 · télécharger le JSON du groupe EUR et contrôler son contenu', async ({ page }) => {
  await login(page);
  await page.goto('/account/data?view=export');
  const panel = page.locator('app-export-panel');
  await panel.locator('#exportGroup').click();
  await panel.getByRole('option', { name: /Voyage recette/ }).click();
  await panel.locator('#export-kind').click();
  await panel.getByRole('option', { name: /JSON du groupe/ }).click();
  const ready = page.waitForEvent('download', { timeout: 10000 });
  await panel.getByRole('button', { name: /Télécharger/ }).click();
  const file = await ready;
  const stream = await file.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const exported = JSON.parse(Buffer.concat(chunks).toString());
  expect(exported.group).toMatchObject({ id: 'voyage', currency: 'EUR' });
  expect(exported.expenses).toEqual([]);
  expect(exported.members).toHaveLength(2);
});
