import { test, expect } from './fixtures.mjs';
import { password, projectId } from './seed.mjs';
import { exportJWK, exportPKCS8, SignJWT } from 'jose';
import { handleRequest } from '../../workers/ourfinance-api/src/index';
import { testKeys, testKeyId } from './worker-keys.mjs';

test('créer un groupe depuis le panneau mobile enregistre le groupe et son propriétaire', async ({ page }) => {
  test.skip(page.viewportSize()?.width !== 390, 'Parcours complet sur mobile à 390 px');
  const { privateKey, publicKey } = await testKeys;
  const email = `mobile-group-${crypto.randomUUID()}@example.invalid`;
  const authUrl = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
  const created = await fetch(`${authUrl}/accounts:signUp?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  expect(created.ok).toBe(true);
  const { localId } = await created.json();
  const verified = await fetch(`${authUrl}/accounts:update?key=demo`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ localId, emailVerified: true }) });
  expect(verified.ok).toBe(true);
  const publicJwk = { ...await exportJWK(publicKey), kid: testKeyId, alg: 'RS256', use: 'sig' };
  const nativeFetch = globalThis.fetch;
  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  expect(emulator).toBeTruthy();
  const env = {
    FIREBASE_PROJECT_ID: projectId, ALLOWED_ORIGIN: 'http://127.0.0.1:4207', ENABLE_GROUP_CREATION: 'true',
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({ project_id: projectId, client_email: 'ui@ourfinance-test.iam.gserviceaccount.com', private_key: await exportPKCS8(privateKey) }),
    API_RATE_LIMITER: { limit: async () => ({ success: true }) },
  };
  const transport = async (resource, init) => {
    const url = String(resource);
    if (url === 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com') return Response.json({ keys: [publicJwk] });
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'emulator-only' });
    if (url.startsWith('https://firestore.googleapis.com/v1/')) return nativeFetch(url.replace('https://firestore.googleapis.com/v1/', `http://${emulator}/v1/`), { ...init, headers: { ...init?.headers, Authorization: 'Bearer owner' } });
    return nativeFetch(resource, init);
  };
  let createdGroupId = '';
  await page.route('https://worker.invalid/groups', async route => {
    const token = route.request().headers()['authorization']?.replace(/^Bearer /, '');
    const auth = await nativeFetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:lookup?key=demo', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }),
    });
    const uid = (await auth.json()).users?.[0]?.localId;
    expect(uid).toBeTruthy();
    const signedToken = await new SignJWT({ email, email_verified: true }).setProtectedHeader({ alg: 'RS256', kid: testKeyId })
      .setIssuer(`https://securetoken.google.com/${projectId}`).setAudience(projectId).setSubject(uid).setIssuedAt().setExpirationTime('10m').sign(privateKey);
    const request = new Request(route.request().url(), { method: 'POST', headers: {
      Authorization: `Bearer ${signedToken}`, Origin: env.ALLOWED_ORIGIN, 'CF-Connecting-IP': '127.0.0.1', 'Content-Type': 'application/json',
    }, body: route.request().postData() });
    globalThis.fetch = transport;
    try {
      const response = await handleRequest(request, env);
      const body = await response.text();
      if (response.ok) createdGroupId = JSON.parse(body).groupId;
      await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body });
    } finally { globalThis.fetch = nativeFetch; }
  });

  await page.goto('/login');
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.locator('form button[type=submit]').click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.getByRole('button', { name: 'Actions rapides' }).click();
  await page.getByRole('link', { name: 'Créer un groupe' }).click();
  const panel = page.getByRole('dialog', { name: 'Créer un groupe' });
  const name = `Groupe Playwright ${crypto.randomUUID().slice(0, 8)}`;
  await panel.locator('#group-name').fill(name);
  await panel.locator('textarea[name=groupDescription]').fill('Créé depuis le panneau mobile');
  await panel.getByRole('button', { name: 'Créer un groupe' }).click();
  await expect(panel).toBeHidden();
  await expect(page.locator('#group-detail')).toContainText(name);
  expect(createdGroupId).toBeTruthy();
  const root = `http://${emulator}/v1/projects/${projectId}/databases/(default)/documents`;
  const document = async path => {
    const response = await nativeFetch(`${root}/${path}`, { headers: { Authorization: 'Bearer owner' } });
    expect(response.ok).toBe(true);
    return response.json();
  };
  const group = await document(`groups/${createdGroupId}`);
  expect(group.fields.name.stringValue).toBe(name);
  expect(group.fields.currencyCode.stringValue).toBe('CAD');
  expect(group.fields.description.stringValue).toBe('Créé depuis le panneau mobile');
  const ownerId = group.fields.ownerId.stringValue;
  expect((await document(`groups/${createdGroupId}/members/${ownerId}`)).fields.role.stringValue).toBe('owner');
  expect((await document(`users/${ownerId}/groupMemberships/${createdGroupId}`)).fields.status.stringValue).toBe('active');
  await page.reload();
  await expect(page.locator('#header-group')).toContainText(name);
  await page.locator('#header-group').click();
  await expect(page.locator('#header-group-listbox app-ui-group-card').filter({ hasText: name })).toBeVisible();
});
