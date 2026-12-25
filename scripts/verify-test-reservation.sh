#!/usr/bin/env bash
set -euo pipefail

sha="$1"
reservation_json="$2"

[[ "$sha" =~ ^[0-9a-f]{40}$ ]]

# Only this explicit, single-line decision authorizes a TEST deployment.
# Node is already required by the project; anything unexpected must refuse.
node - "$sha" "$reservation_json" <<'NODE'
const { readFileSync } = require('node:fs');

const [sha, file] = process.argv.slice(2);
const comment = JSON.parse(readFileSync(file, 'utf8'));
const githubDate = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const createdAt = githubDate.test(comment.created_at) ? Date.parse(comment.created_at) : NaN;
const ageInSeconds = (Date.now() - createdAt) / 1000;

const authorized =
  comment.user?.login === 'ranouf' &&
  comment.issue_url === 'https://api.github.com/repos/ranouf/OurFinance/issues/30' &&
  ageInSeconds >= 0 &&
  ageInSeconds <= 3600 &&
  typeof comment.body === 'string' &&
  comment.body.replace(/[\r\n]+$/, '') === `Réservation TEST active pour ${sha}`;

if (!authorized) {
  console.error('TEST reservation refused');
  process.exit(1);
}
NODE
