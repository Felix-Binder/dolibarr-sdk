import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Dolibarr } from '../../src/index.ts';
import { loadManifest } from '../../../../tools/generate/manifest.ts';
import { buildModel } from '../../../../tools/generate/naming.ts';
import { fakeFetch, json } from './helpers.ts';

type AnyResource = Record<string, (...args: unknown[]) => Promise<unknown>>;

const model = buildModel(loadManifest());
let checked = 0;

for (const { key, methods } of model) {
  test(`${key} calls its endpoints`, async () => {
    for (const { route, name, paged } of methods) {
      // Expectations come from the manifest, not from generated code.
      const placeholders = route.path.match(/\{\w+\}/g) ?? [];
      const hasBody = route.params.some((p) => p.in === 'body');
      const hasQuery = route.params.some((p) => p.in === 'query' && p.name !== 'pagination_data');
      let n = 0;
      const path = '/api/index.php' + route.path.replace(/\{\w+\}/g, () => `p${++n}`);
      const args = [
        ...placeholders.map((_, i) => `p${i + 1}`),
        ...(hasBody ? [{ b: 1 }] : []),
        ...(hasQuery ? [{ q: 1 }] : []),
        { headers: { 'X-Probe': 'yes' } },
      ];

      for (const [method, search] of [
        [name, hasQuery ? '?q=1' : ''],
        ...(paged ? [[`${name}Page`, '?q=1&pagination_data=1']] : []),
      ] as [string, string][]) {
        const { fetch, calls } = fakeFetch(json('answer'));
        const dolibarr = new Dolibarr({ url: 'http://localhost:3000', apiKey: 'k', fetch });
        const resource = (dolibarr as unknown as Record<string, AnyResource>)[key]!;
        const label = `${key}.${method}`;
        assert.equal(await resource[method]!(...args), 'answer', label);
        assert.equal(calls.length, 1, label);
        assert.equal(calls[0]!.init.method, route.verb, label);
        assert.equal(calls[0]!.url.pathname, path, label);
        assert.equal(calls[0]!.url.search, search, label);
        assert.equal(calls[0]!.init.body, hasBody ? '{"b":1}' : undefined, label);
        assert.equal(calls[0]!.headers.get('X-Probe'), 'yes', label);
      }
      checked++;
    }
  });

  test(`${key} has no other methods`, () => {
    const { fetch } = fakeFetch();
    const dolibarr = new Dolibarr({ url: 'http://localhost:3000', fetch }) as unknown as Record<string, object>;
    const known = new Set(['constructor', 'iterate', ...methods.flatMap((m) => [m.name, `${m.name}Page`])]);
    const actual = Object.getOwnPropertyNames(Object.getPrototypeOf(dolibarr[key]));
    assert.deepEqual(actual.filter((name) => !known.has(name)), []);
  });
}

test('all 577 endpoints were checked', () => assert.equal(checked, 577));
