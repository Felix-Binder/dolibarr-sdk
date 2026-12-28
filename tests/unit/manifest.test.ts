import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadManifest, parseManifest } from '../../tools/generate/manifest.ts';

const manifest = loadManifest();

test('contains every endpoint of Dolibarr 23.0.3', () => {
  assert.equal(manifest.dolibarrVersion, '23.0.3');
  assert.equal(manifest.routes.length, 577);
  assert.equal(new Set(manifest.routes.map((r) => r.resource)).size, 49);
  assert.equal(Object.keys(manifest.entities).length, 63);
});

test('only the login works without a key', () => {
  assert.deepEqual(manifest.routes.filter((r) => r.public).map((r) => r.path), ['/login', '/login']);
});

test('path parameters match the placeholders', () => {
  for (const route of manifest.routes) {
    const placeholders = [...route.path.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
    const params = route.params.filter((p) => p.in === 'path').map((p) => p.name);
    assert.deepEqual(params.sort(), placeholders.sort(), route.path);
  }
});

test('rejects a manifest with missing entities', () => {
  const broken = { ...manifest, missingEntities: ['Facture'] };
  assert.throws(() => parseManifest(JSON.stringify(broken)), /Facture/);
});
