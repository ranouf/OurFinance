import { test, expect, login } from './fixtures.mjs';
import { join } from 'node:path';

/** Les noms viennent du Worker, comme en ligne : les fiches Firestore des membres n'en portent pas. */
const memberNames = page => page.route('https://worker.invalid/groups/*/member-profiles', route => route.fulfill({ json: { members:
  [{ userId: 'camille', displayName: 'Camille' }, ...(route.request().url().includes('/famille/') ? [{ userId: 'alex', displayName: 'Alex' }] : [])] } }));

test('les lignes de groupe sont dans le sélecteur, pas dans Accueil', async ({ page }) => {
  await login(page);
  await expect(page.locator('main app-ui-group-card')).toHaveCount(0);
  await page.locator('#header-group').click();
  const options = page.locator('#header-group-listbox');
  await expect(options.locator('app-ui-group-card')).toHaveCount(2);
  if (process.env.BANNER_AUDIT_DIR) await page.screenshot({ path: join(process.env.BANNER_AUDIT_DIR, `group-selector-${page.viewportSize()?.width < 640 ? 'mobile' : 'desktop'}.png`) });
  await options.getByRole('option', { name: /Voyage recette/ }).click();
  await expect(page.locator('#header-group')).toContainText('Voyage recette (€');
  await expect(page.locator('#header-group img[src="/flags/eu.svg"]')).toBeVisible();
  await page.goto('/groups');
  await expect(page.locator('#group-detail')).toBeVisible();
  await expect(page.locator('#group-detail')).toContainText('Voyage recette');
});

test('la liste des groupes s’ouvre juste sous son champ, à la même largeur', async ({ page }) => {
  test.setTimeout(60000);
  await login(page);
  for (const route of ['/dashboard', '/groups', '/expenses', '/balances', '/statistics']) {
    await page.goto(route);
    const picker = page.locator('#header-group');
    const list = page.locator('#header-group-listbox');
    await expect(picker).toContainText('recette');
    await picker.click();
    await expect(list).toBeVisible();
    const field = await picker.boundingBox();
    const panel = await page.locator('app-dropdown [data-dropdown-panel]').boundingBox();
    expect(panel.y - (field.y + field.height), `${route} : sous le champ`).toBeGreaterThanOrEqual(4);
    expect(panel.y - (field.y + field.height), `${route} : sous le champ`).toBeLessThanOrEqual(12);
    expect(Math.abs(panel.x - field.x), `${route} : aligné`).toBeLessThan(2);
    expect(Math.abs(panel.width - field.width), `${route} : même largeur`).toBeLessThan(2);
    // La ligne choisie est teintée d'un bord à l'autre de la liste, sans cadre blanc au milieu.
    const chosen = list.getByRole('option', { selected: true });
    await expect(chosen).toHaveCSS('background-color', 'rgb(236, 232, 255)');
    await expect(chosen.locator('app-ui-group-card > div')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    // Toucher à côté referme la liste.
    await page.mouse.click(2, 2);
    await expect(list).toHaveCount(0);
  }
  await page.locator('#header-group').press('ArrowDown');
  await expect(page.locator('#header-group-listbox')).toBeVisible();
  await page.locator('#header-group').press('Escape');
  await expect(page.locator('#header-group-listbox')).toHaveCount(0);
  await expect(page.locator('#header-group')).toBeFocused();
});

test('le sélecteur générique change de groupe dans l’en-tête', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 640);
  await login(page);
  const picker = page.locator('#header-group');
  await expect(picker).toContainText('Famille recette ($');
  await expect(picker.locator('img[src="/flags/ca.svg"]')).toBeVisible();
  await picker.click();
  await page.locator('#header-group-listbox').getByRole('option', { name: /Voyage recette/ }).click();
  await expect(picker).toContainText('Voyage recette (€');
  await expect(picker.locator('img[src="/flags/eu.svg"]')).toBeVisible();
});

test('la recherche est sur toutes les pages sauf Mon compte, où le sélecteur de groupe disparaît aussi', async ({ page }) => {
  test.setTimeout(60000);
  await login(page);
  const search = page.locator('header').getByRole('combobox', { name: 'Rechercher' });
  const picker = page.locator('#header-group');
  const avatar = page.locator('header details summary');
  await picker.click();
  await page.locator('#header-group-listbox').getByRole('option', { name: /Voyage recette/ }).click();
  for (const route of ['/dashboard', '/groups', '/balances', '/statistics', '/expenses']) {
    await page.goto(route);
    await expect(search, `${route} : recherche`).toBeVisible();
    await expect(picker, `${route} : groupe`).toContainText('Voyage recette');
  }
  const avatarOnExpenses = await avatar.boundingBox();

  await avatar.click();
  await page.locator('header details').getByRole('link', { name: 'Profil', exact: true }).click();
  await expect(page).toHaveURL(/\/account\/profile$/);
  await expect(page.locator('#profile-name')).toBeVisible();
  await expect(search).toHaveCount(0);
  await expect(picker).toHaveCount(0);

  // Le groupe choisi reste actif après un passage par Mon compte.
  await page.locator('nav a[href="/expenses"]').filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/expenses/);
  await expect(search).toBeVisible();
  await expect(picker).toContainText('Voyage recette');

  for (const route of ['/account', '/account/profile', '/account/preferences', '/account/security', '/account/data?view=backup']) {
    await page.goto(route);
    await expect(page.locator('main app-ui-banner h1')).toBeVisible();
    await expect(search, `${route} : recherche`).toHaveCount(0);
    await expect(picker, `${route} : groupe`).toHaveCount(0);
    const box = await avatar.boundingBox();
    expect(Math.abs(box.x + box.width - avatarOnExpenses.x - avatarOnExpenses.width), `${route} : avatar à droite`).toBeLessThan(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  }
  if (page.viewportSize().width < 1024) {
    await page.locator('header a[href="/dashboard"]').focus();
    await page.keyboard.press('Tab');
    await expect(avatar).toBeFocused();
  }
});

test('la recherche suggère les dépenses et explique les résultats vides', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 640);
  await login(page);
  const search = page.locator('#global-expense-search');
  await search.fill('Repas');
  const results = page.locator('#global-expense-results');
  await expect(results.getByRole('button', { name: /Repas de recette/ })).toBeVisible();
  await expect(results.locator('app-ui-list-item').first()).toBeVisible();
  await expect(results.locator('strong').filter({ hasText: 'Repas' })).toBeVisible();
  await expect(results).toContainText('10,01');
  await expect(results).toContainText('%');
  await expect(results.getByRole('button', { name: /Repas de recette/ })).toContainText(/\d+,\d{2}\s*\$/);
  await expect(results.getByRole('button', { name: /Repas de recette/ })).toContainText(/À recevoir pour cette dépense\s*:\s*5,00/);
  await results.getByRole('button', { name: /Repas de recette/ }).click();
  await expect(page).toHaveURL(/\/expenses\?.*expense=/);
  await expect(page.locator('app-expense-history app-ui-list-item').first()).toBeVisible();
  await page.goto('/dashboard');
  await page.locator('#global-expense-search').fill('aucune-depense-fictive-xyz');
  await expect(page.locator('#global-expense-results')).toContainText('Aucune dépense trouvée.', { timeout: 15000 });
});

test('la recherche regroupe les résultats et Tout voir conserve le filtre sur la page des groupes', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 640);
  await login(page);
  await page.locator('#global-expense-search').fill('recette');
  const results = page.locator('#global-expense-results');
  await expect(results.locator('summary')).toHaveCount(3);
  await expect(results.locator('summary').nth(0)).toContainText(/Dépenses \(\d+\)/);
  await expect(results.locator('summary').nth(1)).toContainText('Groupes (2)');
  await expect(results.locator('summary').nth(2)).toContainText(/Participants \(\d+\)/);
  await expect(results.getByRole('button', { name: /Famille recette/ })).toBeVisible();
  await results.locator('details').nth(1).getByRole('button', { name: /Tout voir/ }).click();
  await expect(page).toHaveURL(/\/groups\?search=recette/);
  await expect(page.locator('#groups-search')).toHaveValue('recette');
  await expect(page.locator('#group-card-famille')).toBeVisible();
  await expect(page.locator('#group-card-voyage')).toBeVisible();
});

test('Tout voir des participants ouvre leur recherche avec le terme conservé', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 640);
  await memberNames(page);
  await login(page);
  await page.locator('#global-expense-search').fill('Camille');
  const participants = page.locator('#global-expense-results details').nth(2);
  await expect(participants.locator('summary')).toContainText(/Participants \([1-9]\d*\)/);
  await participants.getByRole('button', { name: /Tout voir/ }).click();
  await expect(page).toHaveURL(/\/groups\?search=Camille&view=members/);
  await expect(page.locator('#groups-search')).toHaveValue('Camille');
  await expect(page.getByRole('heading', { name: /Participants \([1-9]\d*\)/ })).toBeVisible();
});

test('Tout voir des dépenses ouvre leur historique avec la recherche préremplie', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 640);
  await login(page);
  await page.locator('#global-expense-search').fill('Repas');
  const expenses = page.locator('#global-expense-results details').first();
  await expect(expenses.locator('summary')).toContainText('Dépenses (1)');
  await expenses.getByRole('button', { name: /Tout voir/ }).click();
  await expect(page).toHaveURL(/\/expenses\?group=famille&search=Repas/);
  await expect(page.getByPlaceholder('Rechercher une dépense')).toHaveValue('Repas');
});

test('les accordéons se replient et un groupe trouvé ouvre sa page', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 640);
  await login(page);
  await page.locator('#global-expense-search').fill('Famille');
  const results = page.locator('#global-expense-results');
  const groups = results.locator('details').nth(1);
  await expect(groups.locator('summary')).toContainText('Groupes (1)');
  await groups.locator('summary').click();
  await expect(groups).not.toHaveAttribute('open', '');
  await groups.locator('summary').click();
  await expect(groups).toHaveAttribute('open', '');
  await groups.getByRole('button', { name: /Famille recette/ }).click();
  await expect(page).toHaveURL(/\/groups\?group=famille&view=detail/);
  await expect(page.locator('#group-detail')).toBeVisible();
});

test('un participant trouvé ouvre les membres de son groupe', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 640);
  await memberNames(page);
  await login(page);
  await page.locator('#global-expense-search').fill('Alex');
  const participants = page.locator('#global-expense-results details').nth(2);
  await expect(participants.locator('summary')).toContainText('Participants (1)');
  await participants.getByRole('button', { name: /Alex/ }).click();
  await expect(page).toHaveURL(/\/groups\?group=famille&view=detail&tab=members/);
  await expect(page.locator('#group-detail')).toBeVisible();
});
