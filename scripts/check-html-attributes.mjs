import { globSync, readFileSync, writeFileSync } from 'node:fs';

const write = process.argv.includes('--write');
const violations = [];
for (const file of globSync('src/app/**/*.html')) {
  const source = readFileSync(file, 'utf8');
  const tagPattern = /<[a-z][\w:-]*\b(?:"[^"]*"|'[^']*'|[^'">])*>/gs;
  let formatted = '';
  let cursor = 0;
  for (const match of source.matchAll(tagPattern)) {
    const tag = match[0];
    formatted += source.slice(cursor, match.index);
    cursor = match.index + tag.length;
    const name = /^<[a-z][\w:-]*/.exec(tag)?.[0] ?? '';
    const attributes = [
      ...tag.slice(name.length, -1).matchAll(/\s+[^\s=/>]+(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?/gs),
    ].map((match) => match[0].trim());
    if (attributes.length < 2) {
      formatted += tag;
      continue;
    }
    const column = formatted.split('\n').at(-1).length + name.length + 1;
    formatted += `${name} ${attributes.join(`\n${' '.repeat(column)}`)}${tag.endsWith('/>') ? ' />' : '>'}`;
  }
  formatted += source.slice(cursor);
  if (source === formatted) continue;
  if (write) writeFileSync(file, formatted);
  else violations.push(file);
}
if (violations.length) {
  console.error(`HTML attribute layout differs in:\n${violations.join('\n')}`);
  process.exitCode = 1;
}
