// Compile l'application en gravant sa version dans le JavaScript, puis publie la même
// valeur dans version.json. Le service worker ne met pas ce fichier en cache : l'app
// ouverte peut donc comparer sa propre version à celle réellement déployée.
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Date et heure du commit (Toronto, fuseau du propriétaire), puis SHA court : 2026.12.26-0218+b36b182. */
export function buildVersion(committedAt, sha) {
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error('SHA de commit invalide');
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Toronto',
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    })
      .formatToParts(new Date(committedAt))
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}.${parts.month}.${parts.day}-${parts.hour}${parts.minute}+${sha.slice(0, 7)}`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const [committedAt, sha] = execFileSync('git', ['log', '-1', '--format=%cI %H'], {
    cwd: root,
    encoding: 'utf8',
  })
    .trim()
    .split(' ');
  const version = buildVersion(committedAt, sha);
  const build = spawnSync(
    process.execPath,
    [
      'node_modules/@angular/cli/bin/ng.js',
      'build',
      '--define',
      `OURFINANCE_VERSION=${JSON.stringify(version)}`,
      ...process.argv.slice(2),
    ],
    { cwd: root, stdio: 'inherit' },
  );
  if (build.status !== 0) process.exit(build.status ?? 1);
  writeFileSync(`${root}dist/ourfinance/browser/version.json`, `${JSON.stringify({ version })}\n`);
  console.log(`Version ${version}`);
}
