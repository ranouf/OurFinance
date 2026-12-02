import { test } from 'node:test';
import { strictEqual } from 'node:assert';
import { exportJWK, exportPKCS8, generateKeyPair, SignJWT } from 'jose';
import { handleRequest } from '../../workers/ourfinance-api/src/index';

const project = 'ourfinance-test';
const emulator = process.env['FIRESTORE_EMULATOR_HOST'];
const root = `projects/${project}/databases/(default)/documents`;
const base = `http://${emulator}/v1/${root}`;

test('Worker HTTP et Firestore émulé : identité, création, idempotence et révocation', { skip: !emulator }, async () => {
  const groupId = `expense-integration-${crypto.randomUUID()}`;
  const expenseId = crypto.randomUUID();
  const originalFetch = globalThis.fetch;
  const fields = (values: Record<string, string>) => ({ fields: Object.fromEntries(Object.entries(values).map(([key, value]) => [key, { stringValue: value }])) });
  const put = async (path: string, values: Record<string, string>) => {
    const response = await originalFetch(`${base}/${path}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify(fields(values)) });
    if (response.status !== 200) strictEqual(response.status, 200, `${path}: ${await response.text()}`);
  };
  const read = async (path: string) => {
    const response = await originalFetch(`${base}/${path}`, { headers: { Authorization: 'Bearer owner' } });
    if (response.status !== 200) strictEqual(response.status, 200, `${path}: ${await response.text()}`);
    return await response.json() as { fields: Record<string, { stringValue?: string; integerValue?: string }> };
  };
  await put(`groups/${groupId}`, { name: 'Groupe fictif', currencyCode: 'CAD', status: 'active', ownerId: 'alice' });
  await put(`groups/${groupId}/members/alice`, { status: 'active', role: 'owner' });
  await put(`groups/${groupId}/members/bob`, { status: 'active', role: 'member' });
  const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true });
  const publicJwk = { ...await exportJWK(publicKey), kid: 'integration-key', alg: 'RS256', use: 'sig' };
  const env = { FIREBASE_PROJECT_ID: project, ALLOWED_ORIGIN: 'https://ourfinance-test.web.app', ENABLE_TEST_EXPENSES: 'true',
    API_RATE_LIMITER: { limit: async () => ({ success: true }) },
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({ project_id: project, client_email: `integration@${project}.iam.gserviceaccount.com`, private_key: await exportPKCS8(privateKey) }) };
  const token = await new SignJWT({ email: 'alice@example.invalid', email_verified: true })
    .setProtectedHeader({ alg: 'RS256', kid: 'integration-key' })
    .setIssuer(`https://securetoken.google.com/${project}`).setAudience(project).setSubject('alice').setIssuedAt().setExpirationTime('10m').sign(privateKey);
  const transport: typeof fetch = (async (resource: string | URL | Request, init?: RequestInit) => {
    const url = String(resource);
    if (url === 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com') return Response.json({ keys: [publicJwk] });
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'emulator-only' });
    if (!url.startsWith('https://firestore.googleapis.com/v1/')) throw new Error(`Unexpected provider: ${url}`);
    return originalFetch(url.replace('https://firestore.googleapis.com/v1/', `http://${emulator}/v1/`), { ...init, headers: { ...init?.headers, Authorization: 'Bearer owner' } });
  }) as typeof fetch;
  const input = { idempotencyKey: expenseId, description: 'Repas fictif', categoryId: 'restaurant', currency: 'CAD', date: '2026-11-27', amountMinor: 101,
    payments: [{ userId: 'alice', amountMinor: 101 }], splitMode: { kind: 'equal' as const, users: ['alice', 'bob'] } };
  globalThis.fetch = transport;
  try {
    const post = (body: object, bearer = token, origin = env.ALLOWED_ORIGIN) => handleRequest(new Request(`https://api.example/groups/${groupId}/expenses`, {
      method: 'POST', headers: { Authorization: `Bearer ${bearer}`, Origin: origin, 'CF-Connecting-IP': '127.0.0.1', 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }), env);
    const first = await post(input);
    strictEqual(first.status, 201);
    strictEqual((await first.json() as { expenseId?: string }).expenseId, expenseId);
    const repeated = await post(input);
    strictEqual(repeated.status, 201);
    strictEqual((await repeated.json() as { expenseId?: string }).expenseId, expenseId);
    strictEqual((await post({ ...input, description: 'Autre repas fictif' })).status, 409);
    strictEqual((await post({ ...input, idempotencyKey: crypto.randomUUID() }, 'invalid-token')).status, 401);
    strictEqual((await post({ ...input, idempotencyKey: crypto.randomUUID() }, token, 'https://foreign.invalid')).status, 403);
    await put(`groups/${groupId}/members/alice`, { status: 'revoked', role: 'owner' });
    strictEqual((await post({ ...input, idempotencyKey: crypto.randomUUID() })).status, 403);
  } finally { globalThis.fetch = originalFetch; }
  const stored = await read(`groups/${groupId}/expenses/${expenseId}`);
  strictEqual(stored.fields['amountMinor']?.integerValue, '101');
  strictEqual(stored.fields['description']?.stringValue, input.description);
  strictEqual((await read(`users/alice/groupPreferences/${groupId}`)).fields['modeJson']?.stringValue, JSON.stringify(input.splitMode));
  strictEqual((await read(`groups/${groupId}/activity/${expenseId}`)).fields['action']?.stringValue, 'expense_created');
});
