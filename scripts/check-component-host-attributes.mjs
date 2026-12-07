import { readFileSync, globSync } from 'node:fs';

const violations = [];
for (const file of globSync('src/app/**/*.html')) {
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(/<app-[\w-]+\b[^>]*>/gs)) {
    if (
      /\s(?:class|style|\[class\]|\[style\]|\[class\.[\w-]+\]|\[style\.[\w-]+\])\s*=/.test(match[0])
    ) {
      const line = source.slice(0, match.index).split('\n').length;
      violations.push(`${file}:${line}: generic component host must not receive class or style`);
    }
  }
}
if (violations.length) {
  console.error(violations.join('\n'));
  process.exitCode = 1;
}
