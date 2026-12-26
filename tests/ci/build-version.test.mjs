import { test } from 'node:test';
import { match, strictEqual, throws } from 'node:assert';
import { readFileSync } from 'node:fs';
import { buildVersion } from '../../scripts/build-app.mjs';

const sha = 'b36b18203e0c2d2c35fa5f4730a9ec26fd4bb82d';

test('la version vient de la date du commit à Toronto et de son SHA', () => {
  strictEqual(buildVersion('2026-12-26T07:18:49Z', sha), '2026.12.26-0218+b36b182');
  strictEqual(buildVersion('2026-07-01T03:30:00Z', sha), '2026.06.30-2330+b36b182');
  strictEqual(buildVersion('2026-12-26T00:05:00-05:00', sha), '2026.12.26-0005+b36b182');
  throws(() => buildVersion('2026-12-26T07:18:49Z', 'main'));
});

test('le build publié grave la version et la garde hors du cache du service worker', () => {
  strictEqual(JSON.parse(readFileSync('package.json', 'utf8')).scripts.build, 'node scripts/build-app.mjs');
  const cached = JSON.parse(readFileSync('ngsw-config.json', 'utf8')).assetGroups.flatMap(group => group.resources.files);
  strictEqual(cached.some(pattern => pattern.includes('json') && pattern !== '/app-config.json'), false);
  match(readFileSync('firebase.json', 'utf8'), /"Cache-Control", "value": "no-cache"/);
});
