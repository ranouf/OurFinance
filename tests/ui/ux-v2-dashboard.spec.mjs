import { test, expect, login } from './fixtures.mjs';
import { expectHeaderGroup, selectHeaderGroup } from './header-picker.mjs';
test.use({ video: 'on' });

test('H1 · les liens de l’Accueil ont une cible tactile de 44 px', async ({ page }, testInfo) => {
  test.skip(![320, 390, 1280].includes(page.viewportSize()?.width ?? 0));
  await login(page);
  if (page.viewportSize().width >= 640) await selectHeaderGroup(page, 'famille');
  const links = [
    page.locator('main a[routerlink="/expenses"]').filter({ hasText: /Tout voir/ }).first(),
  ];
  if (page.viewportSize().width >= 640) {
    links.push(page.locator('main a[routerlink="/statistics"]').filter({ hasText: /Tout voir/ }).first());
    links.push(page.locator('app-group-overview a[routerlink="/groups"]').first());
  }
  await expect(links[0]).toBeVisible();
  for (const link of links.slice(1)) await expect(link).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('dashboard-touch-targets.png'), fullPage: true });
  for (const link of links) {
    const box = await link.boundingBox();
    expect(box?.width, 'largeur de la cible tactile').toBeGreaterThanOrEqual(44);
    expect(box?.height, 'hauteur de la cible tactile').toBeGreaterThanOrEqual(44);
  }
  // « Tout voir » a le même style sur toutes les cartes.
  const styles = await page.locator('main a').filter({ hasText: /Tout voir/, visible: true }).evaluateAll(items => items.map(item => {
    const { fontSize, fontWeight, color, height } = getComputedStyle(item);
    return [fontSize, fontWeight, color, height].join(' ');
  }));
  expect(styles.length).toBeGreaterThan(1);
  expect(new Set(styles).size, styles.join(' | ')).toBe(1);
});

test('H1 · le logo et le menu du profil offrent une cible tactile de 44 px', async ({ page }, testInfo) => {
  test.skip(![320, 390].includes(page.viewportSize()?.width ?? 0));
  await login(page);
  const logo = page.locator('header a[routerlink="/dashboard"]');
  await expect(logo).toBeVisible();
  const logoBox = await logo.boundingBox();
  expect(logoBox?.height).toBeGreaterThanOrEqual(44);
  await page.locator('header details summary').click();
  const actions = page.locator('header details a, header details button');
  await expect(actions).toHaveCount(5);
  await page.screenshot({ path: testInfo.outputPath('profile-menu-touch-targets.png') });
  for (const action of await actions.all()) {
    const box = await action.boundingBox();
    expect(box?.width).toBeGreaterThanOrEqual(44);
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
});

test('D1 · groupe global, recherche et montants du mois restent dans la devise du groupe', async ({ page }, testInfo) => {
  test.skip(page.viewportSize()?.width < 640, 'La composition mobile utilise les cartes de groupe');
  await login(page);
  await expectHeaderGroup(page, 'famille');
  await expect(page.getByText('On te doit', { exact: true }).filter({ visible: true })).toBeVisible();
  await expect(page.getByText('Ma part ce mois-ci').filter({ visible: true })).toBeVisible();
  const banner = page.locator('.dashboard-cloud img:visible');
  await expect(banner).toHaveCount(1);
  await expect(banner).toHaveJSProperty('complete', true);
  expect(await banner.evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
  await page.addStyleTag({ content: '.firebase-emulator-warning { display: none !important; }' });
  await page.screenshot({ path: testInfo.outputPath('dashboard-real.png') });
  await selectHeaderGroup(page, 'voyage');
  await expectHeaderGroup(page, 'voyage');
  await expect(page.locator('.dashboard-cloud').getByText('Voyage recette').filter({ visible: true }).first()).toBeVisible();
  const cloud = await page.locator('.dashboard-cloud').boundingBox();
  const rightEdges = await page.locator('.dashboard-cloud > *:visible').evaluateAll(items => items.map(item => item.getBoundingClientRect().right));
  expect(Math.max(...rightEdges)).toBeLessThanOrEqual(cloud.x + cloud.width + 1);
  await expect(page.getByText('Tes comptes sont équilibrés', { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await page.reload();
  await expectHeaderGroup(page, 'voyage');
  await selectHeaderGroup(page, 'famille');
  await page.locator('#global-expense-search').fill('Repas');
  await page.locator('header form[role=search]').press('Enter');
  await expect(page).toHaveURL(/\/expenses\?.*group=famille.*search=Repas/);
  await expect(page.locator('input[name=historySearch]')).toHaveValue('Repas');
  await expect(page.getByRole('searchbox', { name: 'Rechercher une dépense' })).toHaveCount(0);
  await page.screenshot({ path: testInfo.outputPath('dashboard-search.png'), fullPage: true });
});

test('D1 mobile · bannière compacte et accès au détail du groupe par le sélecteur', async ({ page }) => {
  test.skip(page.viewportSize()?.width >= 640, 'Composition mobile uniquement');
  await login(page);
  const hero = page.locator('.dashboard-mobile-hero');
  await expect(hero).toBeVisible();
  const box = await hero.boundingBox();
  expect(box.width / box.height).toBeGreaterThan(2);
  await expect(page.locator('main app-ui-group-card')).toHaveCount(0);
  await page.locator('#header-group').click();
  await page.locator('#header-group-listbox').getByRole('option', { name: /Voyage recette/ }).click();
  await page.goto('/groups');
  await expect(page.locator('#group-detail')).toContainText('Voyage recette');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBeTruthy();
});

test.describe('preuves visuelles Dashboard', () => {
  test('D5 · visite commentée des actions principales', async ({ page }) => {
    test.skip(page.viewportSize()?.width !== 1280, 'Le sélecteur mobile est remplacé par les cartes de groupe');
    await login(page);
    await page.addStyleTag({ content: '.firebase-emulator-warning { display: none !important; }' });
    await page.waitForTimeout(600);
    await selectHeaderGroup(page, 'voyage');
    await expectHeaderGroup(page, 'voyage');
    await page.waitForTimeout(500);
    await selectHeaderGroup(page, 'famille');
    await page.waitForTimeout(500);
    await page.getByRole('link', { name: 'Ajouter une dépense' }).filter({ visible: true }).first().click();
    await expect(page.getByRole('textbox', { name: 'Description' })).toBeVisible();
  });
});

test('D2 · le changement de groupe demande de protéger une dépense saisie', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1280, 'Le formulaire mobile recouvre le sélecteur du header');
  await login(page);
  await page.goto('/expenses?action=add');
  await page.getByRole('textbox', { name: 'Description' }).fill('Dépense fictive non enregistrée');
  await selectHeaderGroup(page, 'voyage');
  const dialog = page.getByRole('dialog', { name: 'Changer de groupe ?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Garder le brouillon' }).click();
  await expectHeaderGroup(page, 'famille');
  await expect(page.getByRole('textbox', { name: 'Description' })).toHaveValue('Dépense fictive non enregistrée');
  await selectHeaderGroup(page, 'voyage');
  await dialog.getByRole('button', { name: 'Abandonner et changer' }).click();
  await expectHeaderGroup(page, 'voyage');
  await expect(page.getByRole('textbox', { name: 'Description' })).toHaveValue('');
  await expect(page.getByRole('dialog', { name: 'Quitter la dépense ?' })).toBeHidden();
});

test('D2 · Échap puis réouverture du dialogue conserve la nouvelle sélection', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1280, 'Le formulaire mobile recouvre le sélecteur du header');
  await login(page);
  await page.goto('/expenses?action=add');
  await page.getByRole('textbox', { name: 'Description' }).fill('Brouillon fictif');
  const dialog = page.getByRole('dialog', { name: 'Changer de groupe ?' });
  await selectHeaderGroup(page, 'voyage');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await selectHeaderGroup(page, 'voyage');
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Abandonner et changer' }).click();
  await expectHeaderGroup(page, 'voyage');
});

test('D2 · fermer puis rouvrir dans la même tâche ignore l’ancien événement close', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1280, 'Le formulaire mobile recouvre le sélecteur du header');
  await login(page);
  await page.goto('/expenses?action=add');
  await page.getByRole('textbox', { name: 'Description' }).fill('Brouillon fictif');
  const dialog = page.getByRole('dialog', { name: 'Changer de groupe ?' });
  await selectHeaderGroup(page, 'voyage');
  await expect(dialog).toBeVisible();
  await page.evaluate(() => {
    const modal = document.querySelector('dialog[aria-label="Changer de groupe ?"]');
    const keep = [...modal.querySelectorAll('button')].find(button => button.textContent.includes('Garder le brouillon'));
    keep.click();
  });
  await selectHeaderGroup(page, 'voyage');
  await page.waitForTimeout(100);
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Abandonner et changer' }).click();
  await expectHeaderGroup(page, 'voyage');
});

test('D2c · le formulaire adopte le groupe choisi quand le brouillon est vide', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1280, 'Le formulaire mobile recouvre le sélecteur du header');
  await login(page);
  await page.goto('/expenses?action=add');
  await expect(page.locator('app-expense-form #group')).toHaveCount(0);
  await selectHeaderGroup(page, 'voyage');
  await expectHeaderGroup(page, 'voyage');
  await expect(page.locator('app-expense-form')).toContainText('EUR');
});

test('D2d · éditer une dépense ne remplace pas un brouillon sans confirmation', async ({ page }) => {
  test.skip(page.viewportSize()?.width < 1280, 'Historique et formulaire côte à côte sur ordinateur');
  await login(page);
  await page.goto('/expenses?action=add');
  const description = page.getByRole('textbox', { name: 'Description' });
  await description.fill('Brouillon fictif à conserver');
  const history = page.locator('app-expense-history');
  await history.getByText('Repas de recette', { exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Ouvrir une autre dépense ?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Garder le brouillon' }).click();
  await expect(description).toHaveValue('Brouillon fictif à conserver');
  await history.getByText('Repas de recette', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Abandonner et changer' }).click();
  await expect(description).toHaveValue('Repas de recette');
});

test('D2b · quitter le formulaire demande de conserver ou abandonner le brouillon', async ({ page }) => {
  await login(page);
  await page.goto('/expenses?action=add');
  await page.getByRole('textbox', { name: 'Description' }).fill('Dépense fictive abandonnée');
  await page.getByRole('navigation', { name: 'Navigation principale' }).filter({ visible: true }).first().getByRole('link', { name: 'Accueil' }).click();
  const dialog = page.getByRole('dialog', { name: 'Quitter la dépense ?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Garder le brouillon' }).click();
  await expect(page).toHaveURL(/\/expenses/);
  await expect(page.getByRole('textbox', { name: 'Description' })).toHaveValue('Dépense fictive abandonnée');
  await page.getByRole('navigation', { name: 'Navigation principale' }).filter({ visible: true }).first().getByRole('link', { name: 'Accueil' }).click();
  await dialog.getByRole('button', { name: 'Abandonner et quitter' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  await selectHeaderGroup(page, 'voyage');
  await expectHeaderGroup(page, 'voyage');
  await expect(page.getByRole('dialog', { name: 'Changer de groupe ?' })).toBeHidden();
});

test('D3 · le bouton central mobile ouvre le formulaire du groupe actif', async ({ page }) => {
  test.skip(page.viewportSize()?.width > 390, 'Navigation basse mobile seulement');
  await login(page);
  await page.getByRole('navigation', { name: 'Navigation principale' }).last().getByRole('button', { name: 'Actions rapides' }).click();
  await page.getByRole('link', { name: 'Ajouter une dépense' }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/expenses\?.*group=famille.*action=add/);
  await expect(page.getByRole('textbox', { name: 'Description' })).toBeVisible();
});

test('D3b · le bouton central rouvre le formulaire depuis l’historique mobile', async ({ page }) => {
  test.skip(page.viewportSize()?.width > 390, 'Navigation basse mobile seulement');
  await login(page);
  await page.goto('/expenses');
  const openActions = page.getByRole('navigation', { name: 'Navigation principale' }).last().getByRole('button', { name: 'Actions rapides' });
  await openActions.click();
  await page.getByRole('link', { name: 'Ajouter une dépense' }).filter({ visible: true }).click();
  await expect(page.getByRole('textbox', { name: 'Description' })).toBeVisible();
  await page.locator('app-expense-form').getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('textbox', { name: 'Description' })).toBeHidden();
  await openActions.click();
  await page.getByRole('link', { name: 'Ajouter une dépense' }).filter({ visible: true }).click();
  await expect(page.getByRole('textbox', { name: 'Description' })).toBeVisible();
});

test('D6 · fermer l’invitation par Échap rend le focus au raccourci', async ({ page }) => {
  test.skip(page.viewportSize()?.width < 640, 'Le mobile utilise le menu « + » couvert par mobile-quick-menu.spec.mjs');
  await login(page);
  if (page.viewportSize().width < 640) {
    const trigger = page.getByRole('button', { name: 'Actions rapides' });
    await trigger.click();
    await expect(page.getByRole('link', { name: 'Inviter des membres' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('link', { name: 'Inviter des membres' })).toBeHidden();
    await expect(trigger).toBeFocused();
    return;
  }
  const trigger = page.getByRole('button', { name: 'Inviter des membres' });
  await trigger.click();
  await expect(page.getByRole('dialog', { name: 'Inviter des membres' })).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Inviter des membres' }).getByRole('button', { name: 'Créer une invitation' })).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Inviter des membres' })).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('D7 · un membre voit pourquoi l’invitation est indisponible', async ({ page }) => {
  test.skip(page.viewportSize()?.width < 640, 'Le raccourci d’invitation desktop est masqué sur mobile');
  await login(page, 'alex@example.invalid');
  if (page.viewportSize().width < 640) {
    await page.getByRole('button', { name: 'Actions rapides' }).click();
    await expect(page.getByRole('link', { name: 'Inviter des membres' })).toHaveCount(0);
    return;
  }
  const invite = page.getByRole('link', { name: /Inviter des membres/ }).filter({ visible: true }).first();
  await expect(invite).toContainText('Seul le propriétaire');
  await invite.click();
  await expect(page).toHaveURL(/\/groups#qr-invitations/);
});

test('D4 · sans groupe, les trois parcours de démarrage restent accessibles', async ({ page }) => {
  const email = `new-${crypto.randomUUID()}@example.invalid`;
  const password = 'Only-in-local-emulators-123';
  const authUrl = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
  const created = await fetch(`${authUrl}/accounts:signUp?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  expect(created.ok).toBeTruthy();
  const { localId } = await created.json();
  const verified = await fetch(`${authUrl}/accounts:update?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ localId, emailVerified: true }) });
  expect(verified.ok).toBeTruthy();
  await page.goto('/login');
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.locator('form button[type=submit]').click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.locator('header').getByRole('combobox', { name: 'Rechercher' })).toBeVisible();
  await expect(page.locator('header').getByRole('combobox', { name: 'Choisir un groupe' })).toBeDisabled();
  await expect(page.getByRole('link', { name: /Créer mon premier groupe/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rejoindre un groupe' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Importer mes dépenses' })).toBeVisible();
  await page.locator('#dashboard-invite-link').fill('https://example.invalid/join#invite=invalid');
  await page.getByRole('button', { name: 'Rejoindre un groupe' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Ce code ou lien d’invitation' })).toBeVisible();
  await page.getByRole('link', { name: /Créer mon premier groupe/ }).last().click();
  await expect(page).toHaveURL(/\/groups\?intent=import/);
});


