import { test, expect, login } from './fixtures.mjs';
import { account, document, expense, firestoreHost, ownedGroup, signIn } from './fiction.mjs';
import { selectHeaderGroup } from './header-picker.mjs';

const width = page => page.viewportSize()?.width ?? 0;
const firestore = url => url.host === firestoreHost();

test('P1 · un profil illisible ne propose pas d’écraser les préférences', async ({ page }) => {
  await login(page);
  await page.route(firestore, route => route.abort());
  await page.goto('/account/profile');
  const panel = page.locator('app-profile-panel');
  await expect(panel.getByRole('button', { name: 'Réessayer' })).toBeVisible({ timeout: 20_000 });
  await expect(panel.locator('#profile-name')).toHaveCount(0);
  await page.unroute(firestore);
  await expect(async () => {
    await panel.getByRole('button', { name: 'Réessayer' }).click({ timeout: 1000 });
    await expect(panel.locator('#profile-name')).toBeVisible({ timeout: 4000 });
  }).toPass({ timeout: 20_000 });
});

test('D1 · les montants d’un groupe ne prennent pas la devise du suivant', async ({ page }) => {
  test.skip(width(page) < 1280, 'Récapitulatif sur ordinateur');
  await login(page);
  await page.goto('/expenses');
  const summary = page.locator('[aria-label="Récapitulatif des dépenses"]');
  await expect(summary).toContainText(/5,00/);
  await page.context().setOffline(true);
  await selectHeaderGroup(page, 'voyage');
  await expect(page.locator('#header-group')).toContainText('Voyage recette');
  await expect(summary).toHaveText(/…[^…]*…[^…]*…/);
  await expect(summary).not.toContainText(/5,00/);
  await expect(page.getByText('Soldes indisponibles').first()).toBeVisible({ timeout: 20_000 });
  await expect(summary).not.toContainText(/5,00/);
});

test('B1 · un solde illisible n’est pas affiché comme nul', async ({ page }) => {
  await login(page);
  await page.goto('/balances');
  const cards = page.locator('app-balance-summary .balance-metrics');
  await expect(cards).toContainText('5,00');
  // Une vraie coupure : bloquer les requêtes laisserait servir une connexion déjà ouverte.
  await page.context().setOffline(true);
  await selectHeaderGroup(page, 'voyage');
  await expect(page.locator('app-balance-summary').getByText('Soldes indisponibles')).toBeVisible({ timeout: 20_000 });
  await expect(cards).toContainText('—');
  await expect(cards).not.toContainText('0,00');
});

test('G1 · un groupe créé dont la liste échoue n’est pas annoncé comme refusé', async ({ page }) => {
  const { address, localId } = await account('creation');
  await ownedGroup(localId, 'Groupe initial');
  await signIn(page, address);
  await expect(page.locator('#header-group')).toContainText('Groupe initial');
  let created = 0;
  await page.route('https://worker.invalid/groups', async route => {
    created++;
    const id = await ownedGroup(localId, 'Groupe nouveau');
    await page.context().setOffline(true);
    await route.fulfill({ status: 201, json: { groupId: id, id } });
  });
  await page.goto('/groups?action=create');
  await page.locator('#group-name').fill('Groupe nouveau');
  const dialog = page.getByRole('dialog', { name: 'Créer un groupe' });
  await dialog.locator('button[type=submit]').click();
  await expect(page.getByText('Liste des groupes indisponible.').first()).toBeVisible({ timeout: 20_000 });
  await expect(dialog).toBeHidden();
  await page.context().setOffline(false);
  await expect(async () => {
    const retry = page.getByRole('button', { name: 'Réessayer' }).first();
    if (await retry.isVisible()) await retry.click();
    await expect(page.locator('#header-group')).toContainText('Groupe nouveau', { timeout: 4000 });
  }).toPass({ timeout: 20_000 });
  expect(created).toBe(1);
});

test('H1 · rouvrir le même groupe depuis la recherche y ramène', async ({ page }) => {
  await login(page);
  const open = async () => {
    await page.locator('header input[type=search]').fill('Voyage');
    await page.locator('app-ui-autocomplete').getByRole('button', { name: /Voyage recette/ }).first().click();
  };
  await open();
  await expect(page.locator('#header-group')).toContainText('Voyage recette');
  await selectHeaderGroup(page, 'famille');
  await expect(page.locator('#header-group')).toContainText('Famille recette');
  await open();
  await expect(page.locator('#header-group')).toContainText('Voyage recette');
});

test('H1 · un groupe trouvé par « Tout voir » garde ses sections', async ({ page }) => {
  await login(page);
  await page.goto('/groups?search=Voyage');
  await page.locator('#group-card-voyage').click();
  const detail = page.locator('#group-detail');
  await expect(detail).toContainText('Voyage recette');
  await detail.getByRole('tab', { name: 'Membres' }).click();
  await expect(detail.locator('app-group-lifecycle-panel')).toBeVisible();
});

test('H1 · le sélecteur ne propose pas de groupe archivé', async ({ page }) => {
  const { address, localId } = await account('selecteur');
  await ownedGroup(localId, 'Groupe courant');
  await ownedGroup(localId, 'Groupe rangé', 'archived');
  await signIn(page, address);
  await page.locator('#header-group').click();
  await expect(page.getByRole('option', { name: /Groupe courant/ })).toBeVisible();
  await expect(page.getByRole('option', { name: /Groupe rangé/ })).toHaveCount(0);
});

test('P1 · changer de nom met à jour l’initiale de l’en-tête', async ({ page }) => {
  test.skip(width(page) < 1024, 'Même code sur toutes les tailles');
  const { address, localId } = await account('zoe');
  await ownedGroup(localId, 'Groupe prénom');
  await signIn(page, address);
  await expect(page.locator('#header-group')).toContainText('Groupe prénom');
  await page.goto('/account/profile');
  await page.locator('#profile-name').fill('Béatrice');
  await page.getByRole('button', { name: 'Enregistrer le profil' }).click();
  await expect(page.locator('header details summary').first()).toContainText('B');
});

test('C1 · la catégorie choisie reste sélectionnée après son enregistrement', async ({ page }) => {
  const { address, localId } = await account('categories');
  const groupId = await ownedGroup(localId, 'Groupe catégories');
  for (const [id, name] of [['cat-a', 'Première'], ['cat-b', 'Seconde']]) await document(`groups/${groupId}/categories/${id}`, { name, iconId: 'pin', color: 'teal', status: 'active' });
  await page.route(`https://worker.invalid/groups/${groupId}/categories/**`, route => route.fulfill({ status: 200, json: { id: 'cat-b' } }));
  await signIn(page, address);
  await expect(page.locator('#header-group')).toContainText('Groupe catégories');
  await page.goto(`/groups?group=${groupId}&view=detail&tab=categories&category=cat-a`);
  const panel = page.locator('app-category-manager');
  await expect(panel.locator('input[name="categoryName"]')).toHaveValue('Première');
  await panel.locator('#managed-category').click();
  await page.getByRole('option', { name: /Seconde/ }).click();
  await panel.getByRole('button', { name: /^Enregistrer/ }).click();
  await expect(panel.getByText('Catégorie enregistrée')).toBeVisible();
  await expect(panel.locator('input[name="categoryName"]')).toHaveValue('Seconde');
});

test('D3 · supprimer la dépense ouverte ferme son formulaire', async ({ page }) => {
  test.skip(width(page) < 1280, 'Le formulaire et la liste sont côte à côte sur ordinateur');
  const { address, localId } = await account('suppression');
  const groupId = await ownedGroup(localId, 'Groupe suppression');
  await expense(groupId, 'a-retirer', localId, 'Achat à retirer');
  await page.route(`https://worker.invalid/groups/${groupId}/expenses/a-retirer`, async route => {
    await document(`groups/${groupId}/expenses/a-retirer`, { deleted: 'x' });
    await route.fulfill({ status: 204 });
  });
  await signIn(page, address);
  await expect(page.locator('#header-group')).toContainText('Groupe suppression');
  await page.goto('/expenses');
  const row = page.locator('#expense-a-retirer');
  await row.locator('summary').click();
  const form = page.locator('app-expense-form');
  await expect(form.locator('[name=description]')).toHaveValue('Achat à retirer');
  await row.getByRole('button', { name: 'Voir les détails' }).click();
  await row.getByRole('button', { name: 'Supprimer', exact: true }).click();
  await row.getByRole('button', { name: 'Confirmer' }).click();
  await expect(page.locator('section[aria-label="Modifier la dépense"]')).toHaveCount(0);
});

test('D2 · tourner l’écran garde la dépense en cours de saisie', async ({ page }) => {
  test.skip(width(page) < 1280, 'Part de l’affichage ordinateur');
  await login(page);
  await page.goto('/expenses');
  const form = page.locator('app-expense-form');
  await form.locator('[name=description]').fill('Saisie à conserver');
  await page.setViewportSize({ width: 1000, height: 1300 });
  await expect(form.locator('[name=description], [name=mobileDescription]')).toHaveValue('Saisie à conserver');
  await page.setViewportSize({ width: 1366, height: 1000 });
  await expect(form.locator('[name=description]')).toHaveValue('Saisie à conserver');
});

test('R1 · un reçu enregistré sans réponse n’est pas envoyé deux fois', async ({ page }) => {
  const { address, localId } = await account('recu');
  const groupId = await ownedGroup(localId, 'Groupe reçu');
  await expense(groupId, 'achat', localId, 'Achat avec reçu');
  let uploads = 0;
  await page.route(`https://worker.invalid/groups/${groupId}/expenses/achat`, route => route.fulfill({ status: 204 }));
  await page.route(`https://worker.invalid/groups/${groupId}/expenses/achat/attachments`, async route => {
    uploads++;
    await document(`groups/${groupId}/expenses/achat/attachments/recu-${uploads}`, { status: 'active', format: 'png', ownerId: localId });
    await route.abort();
  });
  await signIn(page, address);
  await expect(page.locator('#header-group')).toContainText('Groupe reçu');
  await page.goto('/expenses');
  await page.locator('#expense-achat summary').click();
  const form = page.locator('app-expense-form');
  await form.getByRole('button', { name: 'Ajouter un reçu' }).click();
  const png = Buffer.from(await page.evaluate(() => { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 40; return canvas.toDataURL('image/png').split(',')[1]; }), 'base64');
  await form.locator('input[type=file]:not([capture])').setInputFiles({ name: 'ticket.png', mimeType: 'image/png', buffer: png });
  await form.getByRole('button', { name: 'Retour' }).click();
  await form.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await expect(form.getByText('La dépense est enregistrée, mais pas son reçu.').first()).toBeVisible();
  await form.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await expect(page.locator('section[aria-label="Modifier la dépense"], app-ui-mobile-sheet')).toHaveCount(0);
  expect(uploads).toBe(1);
});

test('B4 · un ancien remboursement visé est cherché au-delà de la première page', async ({ page }) => {
  const { address, localId } = await account('historique');
  const { localId: otherId } = await account('historique-membre');
  const groupId = await ownedGroup(localId, 'Groupe historique', 'active', otherId);
  await Promise.all(Array.from({ length: 25 }, (_, index) => document(`groups/${groupId}/settlements/r${index}`, {
    date: `2026-10-${String(30 - index).padStart(2, '0')}`, currency: 'CAD', amountMinor: 100 + index, fromUserId: localId, toUserId: otherId })));
  await signIn(page, address);
  await expect(page.locator('#header-group')).toContainText('Groupe historique');
  await page.goto('/balances?settlement=r24');
  await expect(page.locator('#settlement-r24')).toBeInViewport();
  await page.goto('/balances?settlement=absent');
  await expect(page.getByText('Ce remboursement est introuvable dans l’historique du groupe.')).toBeVisible();
});

test('B2 · une dette envers une personne partie explique le blocage', async ({ page }) => {
  const { address, localId } = await account('depart');
  const { localId: otherId } = await account('depart-membre');
  const groupId = await ownedGroup(localId, 'Groupe départ', 'active', otherId);
  await document(`groups/${groupId}/members/${otherId}`, { status: 'revoked', role: 'member' });
  await expense(groupId, 'dette', otherId, 'Avance', { payments: [{ userId: otherId, amountMinor: 1000 }], allocations: [{ userId: localId, amountMinor: 1000 }] });
  await signIn(page, address);
  await expect(page.locator('#header-group')).toContainText('Groupe départ');
  await page.goto('/balances');
  await page.locator('app-balance-summary').getByRole('button').filter({ hasText: /10,00/ }).first().click();
  await expect(page.getByText(/Cette personne a quitté le groupe/)).toBeVisible();
});

test('D1 · une recherche tapée juste après un changement de groupe est gardée', async ({ page }) => {
  test.skip(width(page) < 640, 'Recherche par la barre du haut');
  await login(page);
  await page.locator('#header-group').click();
  // Dans la même tâche : la saisie arrive avant que la page ait réagi au nouveau groupe.
  await page.locator('#header-group-listbox').getByRole('option', { name: 'Voyage recette' }).evaluate(option => {
    option.click();
    const input = document.querySelector('#global-expense-search');
    input.value = 'Hôtel';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('#header-group')).toContainText('Voyage recette');
  await expect(page.locator('#global-expense-search')).toHaveValue('Hôtel');
  await selectHeaderGroup(page, 'famille');
  await expect(page.locator('#global-expense-search')).toHaveValue('');
});

test('A3 · le message hors ligne n’est pas caché par le menu', async ({ page }) => {
  await login(page);
  await page.context().setOffline(true);
  const banner = page.getByText(/^Hors ligne/);
  await expect(banner).toBeVisible();
  const box = await banner.boundingBox();
  const sidebar = await page.locator('.pop-sidebar').boundingBox();
  expect(box.x).toBeGreaterThanOrEqual(sidebar ? sidebar.x + sidebar.width : 0);
  expect(box.x + box.width).toBeLessThanOrEqual(width(page));
});

test('R1 · ouvrir une dépense garde le reçu à renvoyer', async ({ page }) => {
  test.skip(width(page) < 1280, 'Formulaire à côté de l’historique');
  const { address, localId } = await account('recu-garde');
  const groupId = await ownedGroup(localId, 'Groupe reçu gardé');
  await expense(groupId, 'achat', localId, 'Achat fictif');
  await page.route(`https://worker.invalid/groups/${groupId}/expenses`, async route => {
    const { idempotencyKey } = route.request().postDataJSON();
    await expense(groupId, idempotencyKey, localId, 'Achat avec reçu');
    await route.fulfill({ status: 201, json: { expenseId: idempotencyKey } });
  });
  await page.route(`https://worker.invalid/groups/${groupId}/expenses/*/attachments`, route => route.fulfill({ status: 503, json: { error: 'indisponible' } }));
  await signIn(page, address);
  await expect(page.locator('#header-group')).toContainText('Groupe reçu gardé');
  await page.goto('/expenses');
  const form = page.locator('app-expense-form');
  await form.locator('[name=description]').fill('Achat avec reçu');
  await form.locator('[name=amount]').fill('10,00');
  await form.getByRole('button', { name: 'Ajouter un reçu' }).click();
  const png = Buffer.from(await page.evaluate(() => { const canvas = document.createElement('canvas'); canvas.width = canvas.height = 40; return canvas.toDataURL('image/png').split(',')[1]; }), 'base64');
  await form.locator('input[type=file]:not([capture])').setInputFiles({ name: 'ticket.png', mimeType: 'image/png', buffer: png });
  await form.getByRole('button', { name: 'Retour' }).click();
  await form.getByRole('button', { name: 'Enregistrer la dépense' }).click();
  const failure = form.getByText('La dépense est enregistrée, mais pas son reçu.').first();
  await expect(failure).toBeVisible();
  await page.locator('#expense-achat summary').click();
  const dialog = page.getByRole('dialog', { name: 'Ouvrir une autre dépense ?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Garder le brouillon' }).click();
  await expect(failure).toBeVisible();
  await page.setViewportSize({ width: 1000, height: 1300 });
  await expect(failure).toBeVisible();
});
