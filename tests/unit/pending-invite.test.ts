import { test } from 'node:test';
import { strictEqual, throws } from 'node:assert';
import { capturePendingInvite, clearPendingInvite, codeInviteUrl, inviteUrl, readPendingInvite, validateInviteLink } from '../../src/app/core/firebase/pending-invite';

test('QR link contains only an opaque token in its fragment', () => {
  const token = 'a'.repeat(43);
  const url = new URL(inviteUrl('https://ourfinance-test.web.app', token));
  strictEqual(url.pathname, '/join');
  strictEqual(url.search, '');
  strictEqual(url.hash, `#invite=${token}`);
  strictEqual(validateInviteLink(url.toString(), url.origin), url.toString());
  throws(() => inviteUrl('http://example.test', token));
  throws(() => inviteUrl('https://example.test', `group.${token}`));
  throws(() => validateInviteLink(`https://evil.example/join#invite=${token}`, url.origin));
  throws(() => validateInviteLink(`https://ourfinance-test.web.app/join?next=evil#invite=${token}`, url.origin));
  throws(() => validateInviteLink(`${url.toString()}&extra=1`, url.origin));
});

test('landing captures and erases the fragment, preserving the invite for authentication', () => {
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
  const calls: string[] = [];
  const history = { state: null, replaceState: (_state: unknown, _title: string, url?: string | URL | null) => { calls.push(String(url)); } };
  const token = 'b'.repeat(43);
  strictEqual(capturePendingInvite({ hash: `#invite=${token}`, pathname: '/join', search: '' }, history, storage), token);
  strictEqual(calls[0], '/join');
  strictEqual(readPendingInvite(storage), token);
  clearPendingInvite(storage);
  strictEqual(readPendingInvite(storage), null);
  strictEqual(capturePendingInvite({ hash: '#invite=invalid', pathname: '/join', search: '' }, history, storage), null);
  strictEqual(calls.length, 2);
});

test('six-character invitation code survives authentication and rejects foreign origins', () => {
  const origin = 'https://ourfinance-test.web.app';
  const link = codeInviteUrl(origin, 'A3F91B');
  strictEqual(validateInviteLink(link, origin), link);
  throws(() => codeInviteUrl(origin, 'not-hex'));
  throws(() => validateInviteLink('https://evil.example/join#code=A3F91B', origin));
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
  let cleaned = '';
  const history = { state: null, replaceState: (_state: unknown, _title: string, url?: string | URL | null) => { cleaned = String(url); } };
  strictEqual(capturePendingInvite({ pathname: '/join', search: '', hash: '#code=A3F91B' }, history, storage), 'A3F91B');
  strictEqual(cleaned, '/join');
});

test('scanner accepts only a single invitation fragment on the current origin', () => {
  const origin = 'http://127.0.0.1:4207';
  const token = 'a'.repeat(43);
  for (const fragment of [`#invite=${token}`, '#code=A3F91B']) {
    strictEqual(validateInviteLink(`${origin}/join${fragment}`, origin), `${origin}/join${fragment}`);
    for (const link of [
      `https://evil.example/join${fragment}`,
      `${origin}/groups${fragment}`,
      `${origin}/join?next=/groups${fragment}`,
      `${origin}/join${fragment}&extra=1`,
    ]) throws(() => validateInviteLink(link, origin));
  }
  throws(() => validateInviteLink(`${origin}/join#code=INVALID`, origin));
});
