import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Dolibarr, DolibarrApiError } from '../../src/index.ts';
import { loadManifest } from '../../../../tools/generate/manifest.ts';
import { url } from './env.ts';

// Dolibarr resolves the route before it checks the key: 401 proves that the
// endpoint exists, and the endpoint itself never runs.
test('every protected endpoint exists', async () => {
  const dolibarr = new Dolibarr({ url, apiKey: 'invalid-key', timeoutMs: 60_000 });
  const queue = loadManifest().routes.filter((route) => !route.public);
  assert.equal(queue.length, 575);
  const wrong: string[] = [];
  const worker = async (): Promise<void> => {
    for (let route = queue.pop(); route; route = queue.pop()) {
      const path = route.path.replace(/\{\w+\}/g, '0');
      const result = await dolibarr.request(route.verb, path).catch((error: unknown) => error);
      const status = result instanceof DolibarrApiError ? result.status : result;
      if (status !== 401) wrong.push(`${route.verb} ${path}: ${String(status)}`);
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  assert.deepEqual(wrong, []);
});
