import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DolibarrApiError } from '../../src/index.ts';
import { loadManifest } from '../../../../tools/generate/manifest.ts';
import { buildModel } from '../../../../tools/generate/naming.ts';
import { connect, needsKey } from './env.ts';

test('status reports the supported version', { skip: needsKey }, async () => {
  const { success } = await connect().status.get();
  assert.equal(success.dolibarr_version, loadManifest().dolibarrVersion);
});

test('every list answers with an array', { skip: needsKey }, async (t) => {
  type Lists = Record<string, { list(query: object): Promise<unknown> }>;
  const dolibarr = connect() as unknown as Lists;
  const keys = buildModel(loadManifest())
    .filter((r) => r.methods.some((m) => m.name === 'list' && m.queryParams.every((p) => !p.required)))
    .map((r) => r.key);
  const unavailable: string[] = [];
  const wrong: string[] = [];
  let arrays = 0;
  const worker = async (): Promise<void> => {
    for (let key = keys.pop(); key; key = keys.pop()) {
      try {
        const result = await dolibarr[key]!.list({ limit: 1 });
        if (Array.isArray(result)) arrays++;
        else wrong.push(`${key}: ${JSON.stringify(result)?.slice(0, 200)}`);
      } catch (error) {
        // Modules that are switched off or rights the test user lacks.
        const expected = error instanceof DolibarrApiError && [401, 403, 404, 501].includes(error.status);
        (expected ? unavailable : wrong).push(`${key}: ${String(error)}`);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  t.diagnostic(`${arrays} lists answered, ${unavailable.length} unavailable:\n${unavailable.join('\n')}`);
  assert.deepEqual(wrong, []);
  assert.ok(arrays > 0, 'no list was available to the test user');
});
