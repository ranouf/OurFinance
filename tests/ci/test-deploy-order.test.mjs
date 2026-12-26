import { test } from 'node:test';
import { match, ok, strictEqual } from 'node:assert';
import { readFileSync } from 'node:fs';

const workflow = name => readFileSync(new URL(`../../.github/workflows/${name}`, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
/** Le texte d'un job, de son nom jusqu'au job suivant. */
const job = (source, name) => {
  const start = source.indexOf(`\n  ${name}:\n`);
  ok(start >= 0, `job ${name} absent`);
  const rest = source.slice(start + 1);
  const next = rest.slice(1).search(/\n {2}(?:[a-z_]+:|#)/);
  return next < 0 ? rest : rest.slice(0, next + 1);
};

test('the automatic TEST release publishes the Worker before the site, at the same commit', () => {
  const auto = workflow('test-hosting-auto-deploy.yml');
  const worker = job(auto, 'worker_test');
  match(worker, /uses: \.\/\.github\/workflows\/test-worker-deploy\.yml/);
  match(worker, /sha: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  match(worker, /workflow_run\.event == 'push'/);
  match(worker, /workflow_run\.head_branch == 'main'/);
  match(worker, /workflow_run\.conclusion == 'success'/);
  match(job(auto, 'hosting_test'), /\n {4}needs: worker_test\n/);
});

test('a manual Worker release still needs the owner and a reservation', () => {
  const worker = job(workflow('test-worker-deploy.yml'), 'worker_test');
  match(worker, /event_name == 'workflow_dispatch' &&\s+github\.actor == 'ranouf' &&\s+github\.triggering_actor == 'ranouf'/);
  match(worker, /name: Check exact SHA and reservation\n\s+if: github\.event_name == 'workflow_dispatch'/);
  strictEqual(worker.match(/verify-test-reservation\.sh/g)?.length, 1);
});
