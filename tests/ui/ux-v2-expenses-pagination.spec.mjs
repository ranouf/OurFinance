import { test, expect, login } from './fixtures.mjs';
import { password } from './seed.mjs';

test('D1 · une recherche continue après cinq pages et garde son contexte au retour', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'La pagination Firestore est indépendante de la largeur et la fixture contient 101 écritures.');
  const auth = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
  const email = `paging-${crypto.randomUUID()}@example.invalid`;
  const signup = await fetch(`${auth}/accounts:signUp?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  expect(signup.ok).toBeTruthy();
  const { localId } = await signup.json();
  expect(localId).toBeTruthy();
  const verified = await fetch(`${auth}/accounts:update?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ localId, emailVerified: true }) });
  expect(verified.ok, await verified.text()).toBeTruthy();

  const projectPath = 'projects/ourfinance-test/databases/(default)/documents';
  const groupId = `paging-${testInfo.project.name}`;
  const string = value => ({ stringValue: value });
  const document = (path, fields) => ({ update: { name: `${projectPath}/${path}`, fields } });
  const writes = [
    document(`groups/${groupId}`, { name: string('Groupe pagination'), currencyCode: string('CAD'), ownerId: string(localId), status: string('active') }),
    document(`groups/${groupId}/members/${localId}`, { status: string('active'), role: string('owner') }),
    document(`users/${localId}/groupMemberships/${groupId}`, { groupId: string(groupId), status: string('active') }),
  ];
  for (let index = 0; index <= 100; index++) {
    const date = new Date(Date.UTC(2026, 10, 19 - index)).toISOString().slice(0, 10);
    const allocation = { mapValue: { fields: { userId: string(localId), amountMinor: { integerValue: '100' } } } };
    writes.push(document(`groups/${groupId}/expenses/expense-${index.toString().padStart(3, '0')}`, {
      createdBy: string(localId), date: string(date), description: string(index === 100 ? 'Cible pagination' : `Dépense fictive ${index}`),
      currency: string('CAD'), amountMinor: { integerValue: '100' }, categoryId: string('other'),
      payments: { arrayValue: { values: [allocation] } }, allocations: { arrayValue: { values: [allocation] } },
    }));
  }
  const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
  const saved = await fetch(`http://${firestoreHost}/v1/${projectPath}:batchWrite`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ writes }) });
  expect(saved.ok, await saved.text()).toBeTruthy();

  await login(page, email, 'Groupe pagination');
  await page.goto('/expenses');
  const history = page.locator('app-expense-history');
  await history.getByRole('searchbox', { name: 'Rechercher dans tout l’historique' }).fill('Cible pagination');
  await history.getByRole('button', { name: 'Rechercher', exact: true }).click();
  const target = history.locator('#expense-expense-100');
  await expect(target).toHaveCount(0);
  await expect(history.getByRole('button', { name: 'Continuer la recherche' })).toBeVisible({ timeout: 20_000 });
  await expect(history.getByText('100 dépenses parcourues dans ce groupe.')).toBeVisible();
  await history.getByRole('button', { name: 'Continuer la recherche' }).click();
  await expect(target).toBeVisible();
  await expect(history.getByText('101 dépenses parcourues dans ce groupe.')).toBeVisible();
  await target.getByText('Cible pagination').click();
  await history.getByRole('button', { name: 'Historique des dépenses' }).click();
  await expect(target).toBeVisible();
  await expect(history.getByRole('searchbox', { name: 'Rechercher dans tout l’historique' })).toHaveValue('Cible pagination');
  await expect(history.locator('#expense-expense-100 summary')).toBeFocused();
});
