import { test } from 'node:test';
import { strictEqual } from 'node:assert';
import { pendingDeletedReceipts } from '../../workers/ourfinance-api/src/media-deleted-cleanup';
import type { MediaEnv } from '../../workers/ourfinance-api/src/media';

const project = 'ourfinance-test';
const emulator = process.env['FIRESTORE_EMULATOR_HOST'];
const root = `projects/${project}/databases/(default)/documents`;
const env: MediaEnv = { FIREBASE_PROJECT_ID: project, FIREBASE_SERVICE_ACCOUNT_JSON: '{}',
  CLOUDINARY_CLOUD_NAME: 'fixture', CLOUDINARY_API_KEY: 'key', CLOUDINARY_API_SECRET: 'secret' };

test('la requête de nettoyage reste dans le groupe et trouve un reçu supprimé', { skip: !emulator }, async () => {
  const groupId = `cleanup-${crypto.randomUUID()}`;
  const otherId = `other-${crypto.randomUUID()}`;
  const path = (group: string) => `groups/${group}/expenses/e/attachments/a`;
  const put = async (group: string) => {
    const response = await fetch(`http://${emulator}/v1/${root}/${path(group)}`, {
      method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { status: { stringValue: 'deleted' }, type: { stringValue: 'authenticated' },
        cleanupPending: { booleanValue: true }, publicId: { stringValue: `${project}/${group}/e/a` } } }),
    });
    strictEqual(response.status, 200, await response.text());
  };
  const transport = (async (resource: string | URL | Request, init?: RequestInit) =>
    fetch(String(resource).replace('https://firestore.googleapis.com/v1/', `http://${emulator}/v1/`), {
      ...init, headers: { ...init?.headers, Authorization: 'Bearer owner' },
    })) as typeof fetch;
  try {
    await put(groupId);
    await put(otherId);
    strictEqual(await pendingDeletedReceipts(groupId, 'token', env, transport), 1);
    strictEqual(await pendingDeletedReceipts(otherId, 'token', env, transport), 1);
  } finally {
    await Promise.all([groupId, otherId].map(group => fetch(`http://${emulator}/v1/${root}/${path(group)}`, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } })));
  }
});

test('les reçus des autres groupes ne masquent pas un nettoyage au-delà de la limite globale', { skip: !emulator }, async () => {
  const suffix = crypto.randomUUID();
  const groupId = `cleanup-${suffix}`;
  const otherId = `${groupId}-other`;
  const names = [
    ...Array.from({ length: 101 }, (_, index) => `groups/${otherId}/expenses/e/attachments/a${index}`),
    `groups/${groupId}/expenses/e/attachments/a`,
  ];
  const put = async (name: string) => {
    const parts = name.split('/');
    const group = parts[1];
    const attachment = parts[5];
    const response = await fetch(`http://${emulator}/v1/${root}/${name}`, {
      method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: { status: { stringValue: 'deleted' }, type: { stringValue: 'authenticated' },
        cleanupPending: { booleanValue: true }, publicId: { stringValue: `${project}/${group}/e/${attachment}` } } }),
    });
    strictEqual(response.status, 200, await response.text());
  };
  const transport = (async (resource: string | URL | Request, init?: RequestInit) =>
    fetch(String(resource).replace('https://firestore.googleapis.com/v1/', `http://${emulator}/v1/`), {
      ...init, headers: { ...init?.headers, Authorization: 'Bearer owner' },
    })) as typeof fetch;
  try {
    await Promise.all(names.map(put));
    strictEqual(await pendingDeletedReceipts(groupId, 'token', env, transport), 1);
  } finally {
    await Promise.all(names.map(name => fetch(`http://${emulator}/v1/${root}/${name}`, {
      method: 'DELETE', headers: { Authorization: 'Bearer owner' },
    })));
  }
});
