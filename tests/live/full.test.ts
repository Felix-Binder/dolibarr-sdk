import assert from 'node:assert/strict';
import { test } from 'node:test';
import { connect, needsWrites } from './env.ts';
import { endpoints, Recorder } from './full/harness.ts';
import { dolibarrErrors, needsSetup } from './full/known.ts';
import { runAll } from './full/scenario.ts';

test('every endpoint answers successfully', { skip: needsWrites }, async (t) => {
  const recorder = new Recorder();
  const api = recorder.wrap(connect());
  try {
    await runAll(api, recorder);
  } finally {
    await recorder.cleanUp();
  }
  const { outcomes, mismatches, leftovers } = recorder;
  const ids = [...endpoints.keys()];
  const failed = ids.filter((id) => outcomes.get(id)?.ok === false).map((id) => `${id}: ${outcomes.get(id)?.error}`);
  const uncalled = ids.filter((id) => !outcomes.has(id));
  t.diagnostic(`${ids.length - failed.length - uncalled.length} of ${ids.length} endpoints succeeded`);
  t.diagnostic(`FAILED ${failed.length}\n${failed.join('\n')}`);
  t.diagnostic(`UNCALLED ${uncalled.length}\n${uncalled.join('\n')}`);
  t.diagnostic(`EMPTY ${recorder.empty.size}\n${[...recorder.empty].join('\n')}`);
  t.diagnostic(`TYPES ${mismatches.size}\n${[...mismatches].map(([id, m]) => `${id}: ${[...m].join('; ')}`).join('\n')}`);
  t.diagnostic(`LEFTOVERS ${leftovers.length}\n${leftovers.join('\n')}`);
  const unexpected = failed.filter((line) => {
    const id = line.slice(0, line.indexOf(':'));
    return !(id in dolibarrErrors) && !(id in needsSetup);
  });
  const repaired = Object.keys(dolibarrErrors).filter((id) => outcomes.get(id)?.ok);
  assert.deepEqual(
    { unexpected, repaired, uncalled, leftovers, types: [...mismatches.keys()] },
    { unexpected: [], repaired: [], uncalled: [], leftovers: [], types: [] },
  );
});
