import { expect } from '@playwright/test';
import { password, projectId } from './seed.mjs';

export const firestoreHost = () => process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
export const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer owner' };

export async function document(path, values) {
  const encode = value => typeof value === 'number' ? { integerValue: String(value) }
    : Array.isArray(value) ? { arrayValue: { values: value.map(encode) } }
    : typeof value === 'object' ? { mapValue: { fields: Object.fromEntries(Object.entries(value).map(([name, item]) => [name, encode(item)])) } } : { stringValue: value };
  const fields = Object.fromEntries(Object.entries(values).map(([name, value]) => [name, encode(value)]));
  const response = await fetch(`http://${firestoreHost()}/v1/projects/${projectId}/databases/(default)/documents/${path}`,
    { method: 'PATCH', headers, body: JSON.stringify({ fields }) });
  expect(response.ok).toBe(true);
}

export async function account(prefix, emailVerified = true) {
  const address = `${prefix}-${crypto.randomUUID()}@example.invalid`;
  const auth = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
  const created = await fetch(`${auth}/accounts:signUp?key=demo`, { method: 'POST', headers, body: JSON.stringify({ email: address, password }) });
  const { localId } = await created.json();
  if (emailVerified) await fetch(`${auth}/accounts:update?key=demo`, { method: 'POST', headers, body: JSON.stringify({ localId, emailVerified: true }) });
  return { address, localId };
}

export async function ownedGroup(localId, name, status = 'active', otherId = '') {
  const id = `tour2-${crypto.randomUUID()}`;
  await document(`groups/${id}`, { name, currencyCode: 'CAD', ownerId: localId, status });
  await document(`groups/${id}/members/${localId}`, { status: 'active', role: 'owner' });
  if (otherId) await document(`groups/${id}/members/${otherId}`, { status: 'active', role: 'member' });
  await document(`users/${localId}/groupMemberships/${id}`, { status: 'active', groupId: id });
  return id;
}

export async function signIn(page, address) {
  await page.goto('/login');
  await page.locator('#login-email').fill(address);
  await page.locator('#login-password').fill(password);
  await page.locator('form button[type=submit]').click();
}

export async function expense(groupId, id, userId, description, extra = {}) {
  await document(`groups/${groupId}/expenses/${id}`, { createdBy: userId, date: '2026-11-19', description, currency: 'CAD', amountMinor: 1000,
    categoryId: 'restaurant', splitSnapshotJson: JSON.stringify({ kind: 'equal', users: [userId] }),
    payments: [{ userId, amountMinor: 1000 }], allocations: [{ userId, amountMinor: 1000 }], ...extra });
}
