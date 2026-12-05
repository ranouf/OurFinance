import { test, expect } from './fixtures.mjs';
import { password, projectId } from './seed.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const firestore = `http://${process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'}/v1/projects/${projectId}/databases/(default)/documents/`;
const auth = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/';

async function write(path, fields) {
  const response = await fetch(firestore + path, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ fields }) });
  if (!response.ok) throw new Error(`Fixture Firestore ${response.status}`);
}

test('M1 · un impact CSV confirmé apparaît dans Soldes puis son annulation rétablit zéro', async ({ page }, testInfo) => {
  const ownerEmail = `qa02-import-${crypto.randomUUID()}@example.invalid`;
  async function createUser(email) {
    const signup = await fetch(`${auth}accounts:signUp?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, returnSecureToken: true }) });
    expect(signup.ok).toBe(true);
    const { localId } = await signup.json();
    const verified = await fetch(`${auth}accounts:update?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ localId, emailVerified: true }) });
    expect(verified.ok).toBe(true);
    return localId;
  }
  const ownerId = await createUser(ownerEmail);
  const peerId = await createUser(`qa02-peer-${crypto.randomUUID()}@example.invalid`);
  const groupId = `qa02_import_${crypto.randomUUID().replaceAll('-', '')}`;
  const s = value => ({ stringValue: value });
  await write(`groups/${groupId}`, { name: s('Import QA-02'), currencyCode: s('CAD'), ownerId: s(ownerId), status: s('active') });
  await write(`groups/${groupId}/members/${ownerId}`, { status: s('active'), role: s('owner') });
  await write(`groups/${groupId}/members/${peerId}`, { status: s('active'), role: s('member') });
  await write(`users/${ownerId}/groupMemberships/${groupId}`, { groupId: s(groupId), status: s('active') });
  await page.goto('/login');
  await page.locator('#login-email').fill(ownerEmail);
  await page.locator('#login-password').fill(password);
  await page.locator('form button[type=submit]').click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const picker = page.getByRole('combobox', { name: 'Choisir un groupe' });
  await picker.selectOption(groupId);
  await page.goto('/balances');
  const balance = page.locator('app-balance-summary .balance-metrics dd').first();
  await expect(balance).toContainText('0,00');
  const imported = { currency: s('CAD'), date: s('2026-11-18'), status: s('active'), sourcePrecision: { integerValue: '2' },
    netImpactsExact: { mapValue: { fields: { [ownerId]: s('6.00'), [peerId]: s('-6.00') } } } };
  await write(`groups/${groupId}/importedRecords/qa02_csv`, imported);
  await page.reload();
  await expect(balance).toContainText('6,00');
  await expect(page.locator('app-balance-summary .balance-transfer-row').first()).toContainText('6,00');
  if (process.env.PR_UI_CAPTURE_DIR) {
    await mkdir(process.env.PR_UI_CAPTURE_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, `import-balance-${testInfo.project.name}.png`), fullPage: true });
  }
  await write(`groups/${groupId}/importedRecords/qa02_csv`, { ...imported, status: s('undone') });
  await page.reload();
  await expect(balance).toContainText('0,00');
});
