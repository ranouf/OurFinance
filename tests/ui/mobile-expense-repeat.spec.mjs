import { test, expect } from './fixtures.mjs';
import { password, projectId } from './seed.mjs';
import { exportJWK, exportPKCS8, SignJWT } from 'jose';
import { handleRequest } from '../../workers/ourfinance-api/src/index';
import { testKeys, testKeyId } from './worker-keys.mjs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

async function capture(page, name) {
  if (!process.env.PR_UI_CAPTURE_DIR) return;
  await mkdir(process.env.PR_UI_CAPTURE_DIR, { recursive: true });
  await page.screenshot({ path: join(process.env.PR_UI_CAPTURE_DIR, name) });
}


async function seedThreeMemberGroup() {
  const auth = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
  const docs = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${projectId}/databases/(default)/documents/`;
  const request = async (url, method, body) => {
    const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify(body) });
    if (!response.ok) throw new Error(`Fixture locale refusée (${response.status}) : ${await response.text()}`);
    return response.json();
  };
  const email = `mobile-repeat-${crypto.randomUUID()}@example.invalid`;
  const owner = await request(`${auth}/accounts:signUp?key=demo`, 'POST', { email, password });
  await request(`${auth}/accounts:update?key=demo`, 'POST', { localId: owner.localId, emailVerified: true });
  const groupId = `mobile-repeat-${crypto.randomUUID().slice(0, 8)}`;
  const ids = [owner.localId];
  for (let i = 1; i <= 2; i++) {
    const person = await request(`${auth}/accounts:signUp?key=demo`, 'POST', { email: `${groupId}-${i}@example.invalid`, password });
    ids.push(person.localId);
  }
  const document = (path, fields) => request(docs + path, 'PATCH', { fields: Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, { stringValue: value }])) });
  await document(`groups/${groupId}`, { name: 'Groupe trois membres', currencyCode: 'CAD', ownerId: ids[0], status: 'active' });
  for (let i = 0; i < ids.length; i++) {
    await document(`groups/${groupId}/members/${ids[i]}`, { status: 'active', role: i === 0 ? 'owner' : 'member', displayName: ['Camille', 'Emma', 'Lucas'][i] });
    await document(`users/${ids[i]}/groupMemberships/${groupId}`, { status: 'active', groupId });
  }
  return { groupId, ids, email };
}

async function bridgeExpenseCreates(page, email) {
  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  expect(emulator).toBeTruthy();
  const { privateKey, publicKey } = await testKeys;
  const publicJwk = { ...await exportJWK(publicKey), kid: testKeyId, alg: 'RS256', use: 'sig' };
  const env = { FIREBASE_PROJECT_ID: projectId, ALLOWED_ORIGIN: 'http://127.0.0.1:4207', ENABLE_TEST_EXPENSES: 'true',
    API_RATE_LIMITER: { limit: async () => ({ success: true }) },
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({ project_id: projectId, client_email: 'ui@ourfinance-test.iam.gserviceaccount.com', private_key: await exportPKCS8(privateKey) }) };
  const nativeFetch = globalThis.fetch;
  const transport = async (resource, init) => {
    const url = String(resource);
    if (url === 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com') return Response.json({ keys: [publicJwk] });
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'emulator-only' });
    if (!url.startsWith('https://firestore.googleapis.com/v1/')) return nativeFetch(resource, init);
    return nativeFetch(url.replace('https://firestore.googleapis.com/v1/', `http://${emulator}/v1/`), { ...init, headers: { ...init?.headers, Authorization: 'Bearer owner' } });
  };
  await page.route('https://worker.invalid/groups/*/expenses', async route => {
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
      await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
    } finally { globalThis.fetch = nativeFetch; }
  });
}

test('mobile · la deuxième dépense reprend les parts pour deux puis trois participants', async ({ page }) => {
  test.skip(page.viewportSize()?.width !== 390, 'Parcours complet à 390 px');
  const { groupId, ids, email } = await seedThreeMemberGroup();
  await bridgeExpenseCreates(page, email);
  await page.goto('/login');
  await page.locator('#login-email').fill(email);
  await page.locator('#login-password').fill(password);
  await page.locator('form button[type=submit]').click();
  await expect(page).toHaveURL(/\/dashboard$/);
  const open = async () => {
    await page.goto(`/expenses?group=${groupId}&action=add`);
    await expect(page.getByRole('heading', { name: 'Ajouter une dépense' }).filter({ visible: true })).toBeVisible();
  };
  const form = page.locator('app-expense-form app-ui-mobile-sheet > section').first();
  const openParticipants = async () => {
    const participants = form.locator('input[type=checkbox]');
    for (let attempt = 0; attempt < 5; attempt++) {
      await form.getByRole('button', { name: 'Modifier les participants' }).click();
      if (await expect(participants).toHaveCount(3, { timeout: 2_000 }).then(() => true, () => false)) return participants;
      await form.getByRole('button', { name: '← Retour' }).click().catch(() => {});
      await expect(form.getByRole('button', { name: 'Modifier les participants' })).toBeVisible();
    }
    await expect(participants).toHaveCount(3);
    return participants;
  };
  const setSplit = async values => {
    await form.getByRole('button', { name: 'Changer la répartition' }).click();
    await form.getByRole('button', { name: 'Pourcentages' }).click();
    const inputs = form.getByRole('textbox', { name: /Valeur pour/ });
    await expect(inputs).toHaveCount(values.length);
    for (let i = 0; i < values.length; i++) await inputs.nth(i).fill(String(values[i]));
    if (values.length === 2) await capture(page, 'actual-expense-split-mobile.png');
    await form.getByRole('button', { name: 'Valider la répartition' }).click();
  };
  const save = async label => {
    await form.locator('[name=mobileDescription]').fill(label);
    await form.locator('[name=mobileAmount]').fill('100');
    await form.getByRole('button', { name: 'Ajouter la dépense' }).click();
    await expect(page.locator('app-expense-history').getByText(label)).toBeVisible({ timeout: 20_000 });
  };
  await open();
  let participants = await openParticipants();
  await expect(form.getByRole('heading', { name: 'Choisir les participants' })).toBeVisible();
  await capture(page, 'actual-expense-participants-mobile.png');
  await participants.nth(2).uncheck();
  await form.getByRole('button', { name: 'Valider les participants' }).click();
  await form.locator('[name=mobileAmount]').fill('100');
  await setSplit([60, 40]);
  await save('Deux personnes première');
  await open();
  await expect(form.getByRole('heading', { name: 'Participants' })).toBeVisible();
  await form.locator('[name=mobileDescription]').fill('Deux personnes deuxième');
  await form.locator('[name=mobileAmount]').fill('100');
  await expect(form.getByText('60 %')).toBeVisible();
  await expect(form.getByText('40 %')).toBeVisible();
  await capture(page, 'actual-expense-mobile.png');
  await save('Deux personnes deuxième');
  await open();
  participants = await openParticipants();
  await participants.nth(2).check();
  await form.getByRole('button', { name: 'Valider les participants' }).click();
  await form.locator('[name=mobileAmount]').fill('100');
  await setSplit([50, 30, 20]);
  await save('Trois personnes première');
  await open();
  await form.locator('[name=mobileDescription]').fill('Trois personnes deuxième');
  await form.locator('[name=mobileAmount]').fill('100');
  for (const share of ['50 %', '30 %', '20 %']) await expect(form.getByText(share)).toBeVisible();
  await capture(page, 'actual-expense-three-mobile.png');
  await save('Trois personnes deuxième');
  const docs = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${projectId}/databases/(default)/documents/groups/${groupId}/expenses`;
  const stored = await (await fetch(docs, { headers: { Authorization: 'Bearer owner' } })).json();
  const entries = stored.documents?.map(doc => doc.fields) ?? [];
  expect(entries).toHaveLength(4);
  const two = entries.filter(item => item.description.stringValue.startsWith('Deux personnes'));
  const three = entries.filter(item => item.description.stringValue.startsWith('Trois personnes'));
  const twoModes = two.map(item => JSON.parse(item.splitSnapshotJson.stringValue));
  const threeModes = three.map(item => JSON.parse(item.splitSnapshotJson.stringValue));
  expect(twoModes).toHaveLength(2);
  expect(threeModes).toHaveLength(2);
  expect(twoModes[1]).toEqual(twoModes[0]);
  expect(threeModes[1]).toEqual(threeModes[0]);
  expect(twoModes[0].kind).toBe('percentage');
  expect(twoModes[0].weightsBasisPoints.map(row => row.value)).toEqual([6000, 4000]);
  expect(threeModes[0].kind).toBe('percentage');
  expect(threeModes[0].weightsBasisPoints.map(row => row.value)).toEqual([5000, 3000, 2000]);
  expect(new Set(threeModes[0].weightsBasisPoints.map(row => row.userId))).toEqual(new Set(ids));
});
