import { globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { emitAll } from './emit.ts';
import { loadManifest } from './manifest.ts';
import { emitPython } from './python.ts';

const manifest = loadManifest();
const repo = join(import.meta.dirname, '../..');
const targets = [
  { dir: 'packages/node/src/generated', pattern: '**/*.ts', files: emitAll(manifest) },
  { dir: 'packages/python/src/dolibarr_sdk/_generated', pattern: '**/*.py', files: emitPython(manifest) },
];

for (const { dir, pattern, files } of targets) {
  const root = join(repo, dir);
  if (process.argv.includes('--check')) {
    const existing = globSync(pattern, { cwd: root });
    const outdated = [
      ...existing.filter((file) => !files.has(file)),
      ...[...files].filter(([file, code]) => !existing.includes(file) || readFileSync(join(root, file), 'utf8') !== code).map(([file]) => file),
    ];
    if (outdated.length > 0) {
      console.error(`Outdated in ${dir}, run "npm run generate":\n${outdated.join('\n')}`);
      process.exitCode = 1;
    }
  } else {
    rmSync(root, { recursive: true, force: true });
    for (const [file, code] of files) {
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), code);
    }
    console.log(`Wrote ${files.size} files to ${dir}`);
  }
}
