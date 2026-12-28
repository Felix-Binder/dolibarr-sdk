import { globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { emitAll } from './emit.ts';
import { loadManifest } from './manifest.ts';

const root = join(import.meta.dirname, '../../packages/node/src/generated');
const files = emitAll(loadManifest());

if (process.argv.includes('--check')) {
  const existing = globSync('**/*.ts', { cwd: root });
  const outdated = [
    ...existing.filter((file) => !files.has(file)),
    ...[...files].filter(([file, code]) => !existing.includes(file) || readFileSync(join(root, file), 'utf8') !== code).map(([file]) => file),
  ];
  if (outdated.length > 0) {
    console.error(`Outdated, run "npm run generate":\n${outdated.join('\n')}`);
    process.exitCode = 1;
  }
} else {
  rmSync(root, { recursive: true, force: true });
  for (const [file, code] of files) {
    mkdirSync(dirname(join(root, file)), { recursive: true });
    writeFileSync(join(root, file), code);
  }
  console.log(`Wrote ${files.size} files to packages/node/src/generated`);
}
