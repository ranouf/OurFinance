import { readFileSync, writeFileSync } from 'node:fs';
import ts from 'typescript';

const files = [
  'src/app/app.routes.ts',
  'src/app/gallery/gallery/gallery.component.ts',
  'src/app/shared/components/ui-button/ui-button.ts',
];
const write = process.argv.includes('--write');
const violations = [];
for (const file of files) {
  const source = readFileSync(file, 'utf8');
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const imports = ast.statements.filter(ts.isImportDeclaration);
  if (imports.length < 2) continue;
  const lines = imports.map((node) => ({
    module: node.moduleSpecifier.text,
    text: source.slice(node.getStart(ast), node.end),
  }));
  const sorted = [...lines].sort((a, b) => {
    const aLocal = a.module.startsWith('.');
    const bLocal = b.module.startsWith('.');
    if (aLocal !== bLocal) return aLocal ? 1 : -1;
    return a.module.localeCompare(b.module, 'en');
  });
  if (lines.every((item, index) => item.module === sorted[index].module)) continue;
  if (write) {
    const start = imports[0].getStart(ast);
    const end = imports.at(-1).end;
    writeFileSync(
      file,
      source.slice(0, start) + sorted.map((item) => item.text).join('\n') + source.slice(end),
    );
  } else violations.push(file);
}
if (violations.length) {
  console.error(`Imports out of order:\n${violations.join('\n')}`);
  process.exitCode = 1;
}
