import assert from 'node:assert/strict';
import { test } from 'node:test';
import { resolveConfig } from '../../src/config.ts';

const base = 'http://localhost:3000/api/index.php';

for (const url of [
  'http://localhost:3000',
  'http://localhost:3000/',
  'http://localhost:3000/api/index.php',
  'http://localhost:3000/api/index.php/',
]) {
  test(`normalizes ${url}`, () => {
    assert.equal(resolveConfig({ url }).baseUrl, base);
  });
}

test('keeps a sub folder', () => {
  assert.equal(resolveConfig({ url: 'https://x.at/erp/' }).baseUrl, 'https://x.at/erp/api/index.php');
});

for (const url of ['', 'localhost:3000', 'ftp://x.at', undefined as unknown as string]) {
  test(`rejects ${JSON.stringify(url)}`, () => {
    assert.throws(() => resolveConfig({ url }), TypeError);
  });
}

test('sets defaults', () => {
  const config = resolveConfig({ url: base });
  assert.equal(config.timeoutMs, 30_000);
  assert.deepEqual(config.headers, {});
  assert.equal(typeof config.fetch, 'function');
});

test('does not echo credentials embedded in a rejected url', () => {
  assert.throws(
    () => resolveConfig({ url: 'ftp://user:geheim@x.at' }),
    (e: Error) => e instanceof TypeError && !e.message.includes('geheim'),
  );
});

test('rejects a key with control characters without echoing it', () => {
  assert.throws(
    () => resolveConfig({ url: base, apiKey: 'gehe\nim' }),
    (e: Error) => e instanceof TypeError && !e.message.includes('gehe'),
  );
});

test('trims whitespace around the key', () => {
  assert.equal(resolveConfig({ url: base, apiKey: ' geheim\n' }).apiKey, 'geheim');
});
