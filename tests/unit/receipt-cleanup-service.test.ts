import assert from 'node:assert/strict';
import test from 'node:test';
import { ReceiptCleanupError, ReceiptCleanupService } from '../../src/app/core/firebase/receipt-cleanup-service';

const user = { getIdToken: async () => 'fictional-token' };
function service(status: number, body: object): ReceiptCleanupService {
  return new ReceiptCleanupService('https://ourfinance-api-dev.example.test', async (url, init) => {
    assert.equal(new URL(String(url)).pathname, '/groups/fictional-group/receipt-upload-jobs/cleanup');
    assert.equal(init?.method, 'POST');
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer fictional-token');
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  });
}

test('la reprise propriétaire distingue le nettoyage terminé et encore en attente', async () => {
  assert.deepEqual(await service(200, { cleaned: 1, pending: 0 }).run(user, 'fictional-group'), { status: 200, cleaned: 1, pending: 0 });
  assert.deepEqual(await service(202, { cleaned: 0, pending: 1 }).run(user, 'fictional-group'), { status: 202, cleaned: 0, pending: 1 });
});

test('le quota reste distinct du refus propriétaire et de la route indisponible', async () => {
  await assert.rejects(service(503, { error: 'provider_quota_exceeded' }).run(user, 'fictional-group'), (error: unknown) => error instanceof ReceiptCleanupError && error.code === 'quota');
  await assert.rejects(service(403, { error: 'forbidden' }).run(user, 'fictional-group'), (error: unknown) => error instanceof ReceiptCleanupError && error.code === 'denied');
  await assert.rejects(service(503, { error: 'Restauration non configurée' }).run(user, 'fictional-group'), (error: unknown) => error instanceof ReceiptCleanupError && error.code === 'unavailable');
});

test('le contrôle en lecture seule signale les fichiers privés en attente avant le login', async () => {
  const status = (code: number, body: object) => new ReceiptCleanupService('https://ourfinance-api-dev.example.test', async (url, init) => {
    assert.equal(new URL(String(url)).pathname, '/groups/fictional-group/receipt-upload-jobs/cleanup');
    assert.equal(init?.method, 'GET');
    assert.equal(new Headers(init?.headers).get('Authorization'), 'Bearer fictional-token');
    return new Response(JSON.stringify(body), { status: code });
  });
  assert.equal(await status(200, { pending: 2 }).pending(user, 'fictional-group'), 2);
  await assert.rejects(status(200, { pending: -1 }).pending(user, 'fictional-group'), (error: unknown) => error instanceof ReceiptCleanupError && error.code === 'unavailable');
  await assert.rejects(status(403, {}).pending(user, 'fictional-group'), (error: unknown) => error instanceof ReceiptCleanupError && error.code === 'denied');
});
test('le contrôle de restauration refuse un statut incomplet et reconnaît la fin du transfert', async () => {
  let body: object = { receiptUploadJobs: { uploading: 1, cleanupPending: 0, more: false } };
  const service = new ReceiptCleanupService('https://ourfinance-api-dev.example.test', async (_url, init) => {
    assert.equal(init?.method, 'GET');
    return Response.json(body);
  });
  assert.deepEqual(await service.uploadStatus(user, 'fictional-group'), { uploading: 1, cleanupPending: 0, more: false });
  body = { receiptUploadJobs: { uploading: 0, cleanupPending: 0, more: false } };
  assert.equal((await service.uploadStatus(user, 'fictional-group')).uploading, 0);
  body = { pending: 0 };
  await assert.rejects(service.uploadStatus(user, 'fictional-group'), ReceiptCleanupError);
});
test('le contrôle de restauration reste fermé si le Worker refuse ou renvoie un état mal formé', async () => {
  await assert.rejects(new ReceiptCleanupService('http://worker.invalid').uploadStatus(user, 'fictional-group'),
    (error: unknown) => error instanceof ReceiptCleanupError && error.code === 'unavailable');
  const status = (code: number, body: object) => new ReceiptCleanupService('https://ourfinance-api-dev.example.test',
    async () => Response.json(body, { status: code }));
  await assert.rejects(status(403, {}).uploadStatus(user, 'fictional-group'), (error: unknown) => error instanceof ReceiptCleanupError && error.code === 'denied');
  await assert.rejects(status(401, {}).uploadStatus(user, 'fictional-group'), ReceiptCleanupError);
  await assert.rejects(status(503, {}).uploadStatus(user, 'fictional-group'), (error: unknown) => error instanceof ReceiptCleanupError && error.code === 'unavailable');
  for (const jobs of [
    { uploading: -1, cleanupPending: 0, more: false },
    { uploading: 0.5, cleanupPending: 0, more: false },
    { uploading: 0, cleanupPending: -1, more: false },
    { uploading: 0, cleanupPending: 0.5, more: false },
    { uploading: 0, cleanupPending: 0, more: 'false' },
    { uploading: 0, cleanupPending: undefined, more: false },
  ]) {
    await assert.rejects(status(200, { receiptUploadJobs: jobs }).uploadStatus(user, 'fictional-group'), ReceiptCleanupError);
  }
});
