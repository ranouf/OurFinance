import { test } from 'node:test';
import { ok, rejects, strictEqual } from 'node:assert';
import type { User } from 'firebase/auth';
import { QrInvitationService, QrInviteRequestError } from '../../src/app/core/firebase/qr-invitation-service';
import { canRetryInvitation, invitationCreateErrorKey, isInvitationCreateError } from '../../src/app/features/groups/qr-invitation-error';
import { qrInvitationText } from '../../src/app/features/groups/qr-invitation-text';

const user = { emailVerified: true, getIdToken: async () => 'fixture-token' } as User;
const createWith = (reply: () => Promise<Response>, owner: User = user) =>
  new QrInvitationService('https://worker.example', reply as typeof fetch, () => 'https://app.example').create(owner, 'group-a');
const keyOf = (attempt: Promise<unknown>) => attempt.then(() => 'created', invitationCreateErrorKey);

test('a Worker older than the app is named, instead of a generic failure', async () => {
  // Réponse exacte du Worker TEST au SHA 387518df : l'invitation existe, sans code court.
  const link = `https://app.example/join#invite=${'x'.repeat(43)}`;
  const reply = async () => Response.json({ invitationId: 'invite-1', link, expiresAt: '2099-12-06T12:00:00.000Z' }, { status: 201 });
  strictEqual(await keyOf(createWith(reply)), 'createServerOutdated');
});

test('each known cause of a refused invitation has its own message', async () => {
  const refused = (status: number, error: string) => keyOf(createWith(async () => Response.json({ error }, { status })));
  strictEqual(await refused(403, 'owner_required'), 'createNotOwner');
  strictEqual(await refused(429, 'rate_limited'), 'createTooMany');
  strictEqual(await refused(503, 'provider_quota_exceeded'), 'createQuota');
  strictEqual(await refused(401, 'Non authentifié'), 'createSignedOut');
  strictEqual(await refused(503, 'firestore_unavailable'), 'createFailed');
  strictEqual(await keyOf(createWith(async () => Response.json({}), { ...user, emailVerified: false } as User)), 'createUnverified');
  strictEqual(invitationCreateErrorKey(new Error('Invalid invitation link')), 'createFailed');
});

test('a lost connection is told apart from a server answer', async () => {
  const offline = async () => { throw new TypeError('Failed to fetch'); };
  await rejects(createWith(offline), (error: unknown) => error instanceof QrInviteRequestError && error.code === 'network_unavailable');
  strictEqual(await keyOf(createWith(offline)), 'createOffline');
  const expiredOffline = { emailVerified: true, getIdToken: async () => { throw Object.assign(new Error('offline'), { code: 'auth/network-request-failed' }); } } as unknown as User;
  strictEqual(await keyOf(createWith(async () => Response.json({}), expiredOffline)), 'createOffline');
});

test('every cause is translated, and retry is offered only where it can help', () => {
  const keys = Object.keys(qrInvitationText.fr).filter(isInvitationCreateError);
  strictEqual(keys.length, 8);
  for (const language of ['fr', 'en', 'ja'] as const) for (const key of keys) ok(qrInvitationText[language][key].length > 10);
  strictEqual(canRetryInvitation('createOffline'), true);
  strictEqual(canRetryInvitation('createServerOutdated'), false);
  strictEqual(canRetryInvitation('revokeFailed'), false);
  strictEqual(canRetryInvitation(null), false);
});
