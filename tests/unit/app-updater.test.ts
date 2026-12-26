import test from 'node:test';
import assert from 'node:assert/strict';
import { AppUpdater, TapSequence, runningVersion, versionLabel, type UpdateBrowser, type UpdateChannel } from '../../src/app/features/app-update/app-updater';

const running = '2026.12.26-0218+b36b182';
const newer = '2026.12.26-0410+c3cb266';

function setup(options: { deployed?: unknown; status?: number; offline?: boolean; controlled?: boolean; enabled?: boolean; check?: 'downloaded' | 'waiting' | 'failed' | 'error'; activated?: boolean } = {}) {
  const calls: string[] = [];
  let listener: ((event: { type: string }) => void) | undefined;
  let now = 0;
  const updates = {
    isEnabled: options.enabled ?? true,
    versionUpdates: { subscribe: (next: (event: { type: string }) => void) => { listener = next; return { unsubscribe: () => { listener = undefined; } }; } },
    checkForUpdate: async () => {
      calls.push('check');
      if (options.check === 'error') throw new Error('service worker absent');
      if (options.check === 'waiting') listener?.({ type: 'NO_NEW_VERSION_DETECTED' });
      return (options.check ?? 'downloaded') === 'downloaded';
    },
    activateUpdate: async () => { calls.push('activate'); return options.activated ?? true; },
  } as unknown as UpdateChannel;
  const browser: UpdateBrowser = {
    fetch: async (url, init) => {
      calls.push('fetch');
      assert.equal(url, '/version.json');
      assert.equal(init.cache, 'no-store');
      assert.equal(new Headers(init.headers).has('ngsw-bypass'), true);
      if (options.offline) throw new TypeError('Failed to fetch');
      return new Response(typeof options.deployed === 'string' && options.deployed.startsWith('<') ? options.deployed : JSON.stringify({ version: options.deployed }), { status: options.status ?? 200 });
    },
    now: () => now,
    controlled: () => options.controlled ?? true,
    forgetAppCache: async () => { calls.push('forget'); },
    reload: () => { calls.push('reload'); },
  };
  const updater = new AppUpdater(updates, browser, running);
  const run = (accepted = true) => updater.update(async () => { calls.push('confirm'); return accepted; }, () => { calls.push('started'); });
  return { calls, run, updater, advance: (ms: number) => { now += ms; } };
}

test('trois appuis rapprochés déclenchent la mise à jour, pas un ni deux', () => {
  const taps = new TapSequence();
  assert.deepEqual([taps.tap(0), taps.tap(400), taps.tap(800)], [false, false, true]);
  assert.equal(taps.tap(1000), false, 'la série repart de zéro');
  assert.equal(taps.tap(2500), false);
  assert.equal(taps.tap(2900), false);
  assert.equal(taps.tap(4500), false, 'un appui trop tardif recommence la série');
});

test('le numéro affiché est celui du build, sans le SHA', () => {
  assert.equal(versionLabel(running), 'v2026.12.26-0218');
  assert.equal(runningVersion, 'dev');
  assert.equal(versionLabel('dev'), 'dev');
});

test('la version déployée déjà installée ne recharge rien', async () => {
  const { calls, run } = setup({ deployed: running });
  assert.equal(await run(), 'current');
  assert.deepEqual(calls, ['fetch']);
});

test('hors ligne ou sans version lisible, rien ne change', async () => {
  const offline = setup({ offline: true });
  assert.equal(await offline.run(), 'offline');
  assert.deepEqual(offline.calls, ['fetch']);
  for (const options of [{ deployed: '<!doctype html>' }, { deployed: undefined }, { deployed: 12 }, { deployed: newer, status: 503 }]) {
    const { calls, run } = setup(options);
    assert.equal(await run(), 'failed');
    assert.deepEqual(calls, ['fetch']);
  }
});

test('une nouvelle version est téléchargée, activée puis rechargée', async () => {
  const { calls, run } = setup({ deployed: newer });
  assert.equal(await run(), 'reloading');
  assert.deepEqual(calls, ['fetch', 'confirm', 'started', 'check', 'activate', 'reload']);
});

test('une version déjà téléchargée mais en attente est activée', async () => {
  const { calls, run } = setup({ deployed: newer, check: 'waiting' });
  assert.equal(await run(), 'reloading');
  assert.deepEqual(calls, ['fetch', 'confirm', 'started', 'check', 'activate', 'reload']);
});

test('si le service worker ne suit pas, son cache est retiré avant de recharger', async () => {
  for (const options of [{ check: 'failed' as const }, { check: 'error' as const }, { activated: false }, { controlled: false }, { enabled: false }]) {
    const { calls, run } = setup({ deployed: newer, ...options });
    assert.equal(await run(), 'reloading');
    assert.deepEqual(calls.slice(-2), ['forget', 'reload'], JSON.stringify(options));
  }
});

test('refuser la confirmation garde la page et la saisie', async () => {
  const { calls, run } = setup({ deployed: newer });
  assert.equal(await run(false), 'cancelled');
  assert.deepEqual(calls, ['fetch', 'confirm']);
});

test('le retour au premier plan cherche une version sans recharger, au plus une fois par minute', () => {
  const { calls, updater, advance } = setup();
  updater.checkInBackground();
  updater.checkInBackground();
  assert.deepEqual(calls, ['check']);
  advance(60_000);
  updater.checkInBackground();
  assert.deepEqual(calls, ['check', 'check']);
  const uncontrolled = setup({ controlled: false });
  uncontrolled.updater.checkInBackground();
  assert.deepEqual(uncontrolled.calls, []);
});
