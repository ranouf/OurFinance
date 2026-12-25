import { test, expect, login } from './fixtures.mjs';
import { password, projectId } from './seed.mjs';

const detail = page => page.locator('#group-detail');

async function userWithArchive() {
  const address = `archive-${crypto.randomUUID()}@example.invalid`;
  const auth = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer owner' };
  const created = await fetch(`${auth}/accounts:signUp?key=demo`, { method: 'POST', headers, body: JSON.stringify({ email: address, password }) });
  const { localId } = await created.json();
  await fetch(`${auth}/accounts:update?key=demo`, { method: 'POST', headers, body: JSON.stringify({ localId, emailVerified: true }) });
  const documents = `http://${process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'}/v1/projects/${projectId}/databases/(default)/documents/`;
  const write = async (path, values) => {
    const fields = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, { stringValue: value }]));
    const response = await fetch(documents + path, { method: 'PATCH', headers, body: JSON.stringify({ fields }) });
    expect(response.ok).toBe(true);
  };
  for (const [name, status] of [['Maison active', 'active'], ['Ancien voyage', 'archived']]) {
    const id = `${status}-${localId}`;
    await write(`groups/${id}`, { name, currencyCode: 'CAD', ownerId: localId, status });
    await write(`groups/${id}/members/${localId}`, { status: 'active', role: 'owner', displayName: 'Camille' });
    await write(`users/${localId}/groupMemberships/${id}`, { status: 'active', groupId: id });
  }
  return address;
}

for (const action of ['join', 'invite']) {
  test(`la fiche du groupe reste visible après la fermeture de l’action ${action}`, async ({ page }) => {
    await login(page);
    await page.goto(`/groups?action=${action}${action === 'invite' ? '&group=famille' : ''}`);
    await expect(page.locator('dialog[open]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
    await expect(page).toHaveURL(/\/groups$/);
    await expect(detail(page)).toBeVisible();
    await page.locator('#header-group').click();
    await page.locator('#header-group-listbox').getByRole('option', { name: /Voyage recette/ }).click();
    await expect(detail(page)).toContainText('Voyage recette');
  });
}

test('la fiche du groupe revient quand la recherche est effacée', async ({ page }) => {
  await login(page);
  await page.goto('/groups?search=Voyage');
  await expect(page.locator('#groups-search')).toHaveValue('Voyage');
  await page.locator('#groups-search').fill('');
  await expect(page).toHaveURL(/\/groups$/);
  await expect(detail(page)).toBeVisible();
});

test('un groupe archivé reste accessible quand un groupe actif existe', async ({ page }) => {
  await login(page, await userWithArchive(), 'Maison active');
  await page.goto('/groups');
  await expect(detail(page)).toContainText('Maison active');
  await page.getByRole('button', { name: /Groupes archivés/ }).filter({ visible: true }).click();
  await page.locator('app-ui-group-card').filter({ hasText: 'Ancien voyage', visible: true }).getByRole('button').click();
  await expect(detail(page)).toContainText('Ancien voyage');
  await page.getByRole('button', { name: /Retour aux groupes/ }).filter({ visible: true }).click();
  await expect(detail(page)).toContainText('Maison active');
});

test('le sélecteur reste prioritaire après un lien direct vers un groupe', async ({ page }) => {
  await login(page);
  await page.goto('/groups?group=voyage&view=detail');
  await expect(detail(page)).toContainText('Voyage recette');
  await page.locator('#header-group').click();
  await page.locator('#header-group-listbox').getByRole('option', { name: /Famille recette/ }).click();
  await expect(detail(page)).toContainText('Famille recette');
  await expect(page.locator('#header-group')).toContainText('Famille recette');
});

test('la recherche de l’en-tête agit aussi sur la page Dépenses', async ({ page }) => {
  await login(page);
  await page.goto('/expenses');
  const entry = page.locator('#expense-repas');
  await expect(entry).toBeVisible();
  const search = page.locator('#global-expense-search');
  await search.fill('introuvable');
  await search.press('Enter');
  await expect(page.locator('[name=historySearch]')).toHaveValue('introuvable');
  await expect(entry).toHaveCount(0);
  await search.fill('Repas');
  await page.locator('#global-expense-results').getByRole('button', { name: /Repas de recette/ }).click();
  await expect(entry.locator('details')).toHaveAttribute('open', '');
});

test('un montant long reste dans sa carte', async ({ page }) => {
  await login(page);
  await page.goto('/balances');
  const card = page.locator('app-balance-summary app-ui-metric-card').first();
  await expect(card).toBeVisible();
  expect(await card.evaluate(element => {
    const value = element.querySelector('.tabular-nums');
    value.textContent = '1 234 567,89 $'.replaceAll(' ', '\u00a0');
    return value.scrollWidth <= value.clientWidth && value.getBoundingClientRect().right <= element.getBoundingClientRect().right;
  })).toBe(true);
});
