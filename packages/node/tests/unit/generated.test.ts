import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { emitAll } from '../../../../tools/generate/emit.ts';
import { loadManifest } from '../../../../tools/generate/manifest.ts';

const root = join(import.meta.dirname, '../../src/generated');

test('src/generated is up to date (npm run generate)', () => {
  const files = emitAll(loadManifest());
  assert.deepEqual(globSync('**/*.ts', { cwd: root }).sort(), [...files.keys()].sort());
  for (const [file, content] of files) {
    assert.ok(readFileSync(join(root, file), 'utf8') === content, `${file} is outdated`);
  }
});

// Dolibarr documents these as strings but was seen returning numbers.
for (const field of ['datem', 'remise_percent']) {
  test(`${field} may be a number`, () => {
    const lines = emitAll(loadManifest()).get('entities.ts')!.split('\n').filter((l) => l.startsWith(`  ${field}?:`));
    assert.ok(lines.length > 0);
    assert.deepEqual([...new Set(lines)], [`  ${field}?: number | string | null;`]);
  });
}

test('warns about every GET endpoint that changes data', () => {
  const files = emitAll(loadManifest());
  const warned = [...files.values()].flatMap((code) =>
    [...code.matchAll(/`GET (\S+)`\n   \* Changes data/g)].map((m) => m[1]),
  );
  assert.deepEqual(warned.sort(), [
    '/accountancy/exportdata',
    '/mailings/clone/{id}',
    '/thirdparties/{id}/generateBankAccountDocument/{companybankid}/{model}',
    '/users/{id}/setGroup/{group}',
    '/users/{id}/setPassword',
  ]);
});
