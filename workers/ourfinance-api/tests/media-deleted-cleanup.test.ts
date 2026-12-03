import { test } from 'node:test';
import { deepStrictEqual, strictEqual, rejects } from 'node:assert';
import { cleanupDeletedReceipts, pendingDeletedReceipts } from '../src/media-deleted-cleanup';
import type { MediaEnv } from '../src/media';

const env: MediaEnv = { FIREBASE_PROJECT_ID: 'ourfinance-test', FIREBASE_SERVICE_ACCOUNT_JSON: '{}',
  CLOUDINARY_CLOUD_NAME: 'fixture', CLOUDINARY_API_KEY: 'key', CLOUDINARY_API_SECRET: 'secret' };
const name = 'projects/ourfinance-test/databases/(default)/documents/groups/g/expenses/e/attachments/a';
const receipt = { document: { name, fields: { status: { stringValue: 'deleted' }, type: { stringValue: 'authenticated' },
  publicId: { stringValue: 'ourfinance-test/g/e/a' } } } };

test('owner cleanup counts and deletes a previously hidden receipt, then clears the durable marker', async () => {
  const calls: string[] = [];
  let cleared = false;
  const transport = (async (resource: string | URL | Request, init?: RequestInit) => {
    const url = String(resource);
    if (url.endsWith('/documents:runQuery')) {
      const query = JSON.parse(String(init?.body));
      deepStrictEqual(query.structuredQuery.where.fieldFilter.value, { booleanValue: true });
      deepStrictEqual(query.structuredQuery.orderBy, [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }]);
      deepStrictEqual(query.structuredQuery.startAt.values, [{ referenceValue:
        'projects/ourfinance-test/databases/(default)/documents/groups/g/expenses/-' }]);
      deepStrictEqual(query.structuredQuery.endAt.values, [{ referenceValue:
        'projects/ourfinance-test/databases/(default)/documents/groups/g/expenses/~' }]);
      return Response.json(cleared ? [] : [receipt]);
    }
    if (url.endsWith('/image/destroy')) { calls.push('destroy'); return Response.json({ result: 'ok' }); }
    if (url.endsWith('/attachments/a?updateMask.fieldPaths=cleanupPending')) {
      calls.push('clear'); cleared = true; return Response.json({});
    }
    throw new Error(`Unexpected request ${url}`);
  }) as typeof fetch;
  strictEqual(await pendingDeletedReceipts('g', 'token', env, transport), 1);
  deepStrictEqual(await cleanupDeletedReceipts('g', 'token', env, transport), { cleaned: 1, pending: 0 });
  deepStrictEqual(calls, ['destroy', 'clear']);
  strictEqual(await pendingDeletedReceipts('g', 'token', env, transport), 0);
});

test('cleanup ignores other groups and rejects a mismatched public ID in the requested group', async () => {
  const transport = (async () => Response.json([{ document: { ...receipt.document, name: name.replace('/groups/g/', '/groups/other/') } }])) as typeof fetch;
  strictEqual(await pendingDeletedReceipts('g', 'token', env, transport), 0);
  const mismatched = (async () => Response.json([{ document: { ...receipt.document, fields: {
    ...receipt.document.fields, publicId: { stringValue: 'ourfinance-test/other/e/a' },
  } } }])) as typeof fetch;
  await rejects(pendingDeletedReceipts('g', 'token', env, mismatched), /invalide/);
});

test('cleanup fails closed when the group pending scan is truncated or malformed', async () => {
  const crowded = (async () => Response.json(Array.from({ length: 101 }, () => receipt))) as typeof fetch;
  await rejects(pendingDeletedReceipts('g', 'token', env, crowded), /Trop de reçus/);
  const malformed = (async () => Response.json({ unexpected: true })) as typeof fetch;
  await rejects(pendingDeletedReceipts('g', 'token', env, malformed), /invalide/);
  const unavailable = (async () => new Response('', { status: 503 })) as typeof fetch;
  await rejects(pendingDeletedReceipts('g', 'token', env, unavailable), /quota|Quota|indisponible/);
  const providerFailure = (async () => new Response('', { status: 500 })) as typeof fetch;
  await rejects(pendingDeletedReceipts('g', 'token', env, providerFailure), /indisponible/);
});

test('cleanup leaves excess receipts pending and retries an unacknowledged marker', async () => {
  const rows = Array.from({ length: 9 }, (_, index) => ({ document: {
    name: name.replace('/attachments/a', `/attachments/a${index}`),
    fields: { ...receipt.document.fields, publicId: { stringValue: `ourfinance-test/g/e/a${index}` } },
  } }));
  let patches = 0;
  const transport = (async (resource: string | URL | Request) => {
    const url = String(resource);
    if (url.endsWith('/documents:runQuery')) return Response.json(rows);
    if (url.endsWith('/image/destroy')) return Response.json({ result: 'ok' });
    if (url.includes('updateMask.fieldPaths=cleanupPending')) {
      patches++;
      return new Response('', { status: patches === 1 ? 500 : 200 });
    }
    throw new Error(`Unexpected request ${url}`);
  }) as typeof fetch;
  deepStrictEqual(await cleanupDeletedReceipts('g', 'token', env, transport), { cleaned: 7, pending: 2 });
  strictEqual(patches, 8);
});
