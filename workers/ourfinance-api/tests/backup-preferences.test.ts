import { withBatchGet } from './batch-get-mock';
import { test } from 'node:test';
import { deepStrictEqual, rejects, strictEqual } from 'node:assert';
import { generateKeyPair, exportPKCS8 } from 'jose';
import { BackupPreferencesError, collectBackupPreferences } from '../src/backup-preferences';

async function fixture(options: { callerRole?: 'owner' | 'member'; callerStatus?: 'active' | 'revoked'; groupStatus?: 'active' | 'archived'; malformedPreference?: boolean; oldPreference?: boolean;
  participantSet?: boolean; malformedParticipantSet?: 'id' | 'mode' | 'members' | 'duplicate';
  failure?: 'begin' | 'transaction' | 'page-token' | 'empty-members' | 'duplicate-member' | 'bad-mode' | 'bad-time' | 'rollback' } = {}) {
  const { privateKey } = await generateKeyPair('RS256', { extractable: true });
  const env = { FIREBASE_PROJECT_ID: 'ourfinance-test', FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({ project_id: 'ourfinance-test', client_email: 'test@ourfinance-test.iam.gserviceaccount.com', private_key: await exportPKCS8(privateKey) }) };
  const root = 'projects/ourfinance-test/databases/(default)/documents';
  let rollbacks = 0;
  let listed = 0;
  const transport = async (resource: string | URL | Request) => {
    const url = String(resource);
    if (url.includes('oauth2.googleapis.com')) return Response.json({ access_token: 'synthetic-service-token' });
    if (url.endsWith(':beginTransaction')) return options.failure === 'begin' ? Response.json({}, { status: 503 }) : Response.json(options.failure === 'transaction' ? {} : { transaction: 'txn' });
    if (url.endsWith(':rollback')) { rollbacks++; if (options.failure === 'rollback') throw new Error('network'); return Response.json({}); }
    if (url.includes('/groups/g/members?')) {
      listed++;
      return Response.json({ documents: options.failure === 'empty-members' ? [] : options.failure === 'page-token' ?
        Array.from({ length: 51 }, (_, index) => ({ name: `${root}/groups/g/members/member${index}`, fields: { status: { stringValue: 'active' } } })) : [
        { name: `${root}/groups/g/members/alice`, fields: { status: { stringValue: 'active' } } },
        { name: `${root}/groups/g/members/${options.failure === 'duplicate-member' ? 'alice' : 'bob'}`, fields: { status: { stringValue: 'revoked' } } },
      ] });
    }
    if (url.includes('/groups/g/members/alice?')) return Response.json({ fields: { status: { stringValue: options.callerStatus ?? 'active' }, role: { stringValue: options.callerRole ?? 'owner' } } });
    if (url.includes('/groupPreferences/g/participantSets?')) return Response.json({ documents: (options.participantSet || options.malformedParticipantSet) && url.includes('/users/alice/') ? Array.from({ length: options.malformedParticipantSet === 'duplicate' ? 2 : 1 }, () => ({
      name: `${root}/users/alice/groupPreferences/g/participantSets/${options.malformedParticipantSet === 'id' ? 'invalid' : 'a'.repeat(64)}`,
      fields: { modeJson: { stringValue: options.malformedParticipantSet === 'mode' ? '{broken' : '{"kind":"equal","users":["alice"]}' }, memberIds: { arrayValue: { values: [{ stringValue: options.malformedParticipantSet === 'members' ? 'bob' : 'alice' }] } },
        updatedAt: { timestampValue: '2026-11-16T18:00:00.123456Z' } },
    })) : [] });
    if (url.includes('/groups/g?')) return Response.json({ fields: { status: { stringValue: options.groupStatus ?? 'active' } } });
    if (url.includes('/users/alice/groupPreferences/g?')) return Response.json({ fields: {
      modeJson: { stringValue: options.failure === 'bad-mode' ? '{broken' : '{"kind":"equal","users":["alice","bob"]}' },
      ...(options.oldPreference ? {} : { memberIds: { arrayValue: { values: options.malformedPreference ? [{ integerValue: '1' }] : [{ stringValue: 'alice' }, { stringValue: 'bob' }] } } }),
      updatedAt: { timestampValue: options.failure === 'bad-time' ? 'invalid' : '2026-11-16T18:00:00.123456Z' },
    } });
    if (url.includes('/users/bob/groupPreferences/g?')) return Response.json({}, { status: 404 });
    throw new Error(`Requête inattendue: ${url}`);
  };
  return { env, transport: withBatchGet(transport), get rollbacks() { return rollbacks; }, get listed() { return listed; } };
}

test('owner reads every member preference in one read-only transaction', async () => {
  const state = await fixture();
  const rows = await collectBackupPreferences('alice', 'g', state.env, state.transport);
  deepStrictEqual(rows.map(row => row.userId), ['alice', 'bob']);
  deepStrictEqual(rows[0].memberIds, ['alice', 'bob']);
  strictEqual(rows[0].updatedAt, '2026-11-16T18:00:00.123Z');
  strictEqual(rows[1].modeJson, null);
  strictEqual(state.listed, 1);
  strictEqual(state.rollbacks, 1);
});

test('owner snapshot includes the private split for a participant set', async () => {
  const state = await fixture({ participantSet: true });
  const rows = await collectBackupPreferences('alice', 'g', state.env, state.transport);
  strictEqual(rows[0].participantSets?.[0].id, 'a'.repeat(64));
  deepStrictEqual(rows[0].participantSets?.[0].memberIds, ['alice']);
  strictEqual(rows[1].participantSets, undefined);
});

test('owner snapshot rejects malformed or duplicate participant preferences', async () => {
  for (const malformedParticipantSet of ['id', 'mode', 'members', 'duplicate'] as const) {
    const state = await fixture({ malformedParticipantSet });
    await rejects(collectBackupPreferences('alice', 'g', state.env, state.transport),
      (error: unknown) => error instanceof BackupPreferencesError && error.code === 'invalid_preference');
    strictEqual(state.rollbacks, 1);
  }
});

test('owner can export preferences after group archival', async () => {
  const state = await fixture({ groupStatus: 'archived' });
  const rows = await collectBackupPreferences('alice', 'g', state.env, state.transport);
  strictEqual(rows.length, 2);
  strictEqual(state.rollbacks, 1);
});

test('legacy preference without memberIds derives participants from modeJson', async () => {
  const state = await fixture({ oldPreference: true });
  const rows = await collectBackupPreferences('alice', 'g', state.env, state.transport);
  deepStrictEqual(rows[0].memberIds, ['alice', 'bob']);
});

test('ordinary or revoked caller cannot list other members’ preferences', async () => {
  for (const options of [{ callerRole: 'member' as const }, { callerStatus: 'revoked' as const }]) {
    const state = await fixture(options);
    await rejects(collectBackupPreferences('alice', 'g', state.env, state.transport), (error: unknown) => error instanceof BackupPreferencesError && error.status === 403);
    strictEqual(state.listed, 0);
    strictEqual(state.rollbacks, 1);
  }
});

test('malformed preference fails the whole snapshot', async () => {
  const state = await fixture({ malformedPreference: true });
  await rejects(collectBackupPreferences('alice', 'g', state.env, state.transport), (error: unknown) => error instanceof BackupPreferencesError && error.code === 'invalid_preference');
  strictEqual(state.rollbacks, 1);
});

test('invalid paths and transaction failures never list private preferences', async () => {
  const state = await fixture();
  await rejects(collectBackupPreferences('alice/other', 'g', state.env, state.transport), BackupPreferencesError);
  await rejects(collectBackupPreferences('alice', 'g/other', state.env, state.transport), BackupPreferencesError);
  strictEqual(state.listed, 0);
  for (const failure of ['begin', 'transaction'] as const) {
    const broken = await fixture({ failure });
    await rejects(collectBackupPreferences('alice', 'g', broken.env, broken.transport), BackupPreferencesError);
    strictEqual(broken.listed, 0);
    strictEqual(broken.rollbacks, 0);
  }
});

test('invalid member pagination and preferences abort the complete snapshot', async () => {
  for (const failure of ['page-token', 'empty-members', 'duplicate-member', 'bad-mode', 'bad-time'] as const) {
    const state = await fixture({ failure });
    await rejects(collectBackupPreferences('alice', 'g', state.env, state.transport), BackupPreferencesError);
    strictEqual(state.rollbacks, 1);
  }
});

test('a failed read-only rollback does not erase a validated snapshot', async () => {
  const state = await fixture({ failure: 'rollback' });
  const rows = await collectBackupPreferences('alice', 'g', state.env, state.transport);
  strictEqual(rows.length, 2);
  strictEqual(state.rollbacks, 1);
});
