import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { test } from 'node:test';
import type { Dolibarr } from '../../../node/src/index.ts';
import { needsWrites } from '../../../node/tests/live/env.ts';
import { endpoints } from '../../../node/tests/live/full/harness.ts';
import { checkEveryEndpoint } from '../../../node/tests/live/full/run.ts';
import { pyName } from '../../../../tools/generate/python.ts';

/** Looks like the Node SDK, but every call runs in Python. */
function python(mode: string) {
  const child = spawn(process.env.PYTHON ?? 'python3', [join(import.meta.dirname, 'bridge.py'), mode], {
    stdio: ['pipe', 'pipe', 'inherit'],
    env: { ...process.env, PYTHONPATH: join(import.meta.dirname, '../../src'), PYTHONDONTWRITEBYTECODE: '1' },
  });
  const answers = createInterface({ input: child.stdout })[Symbol.asyncIterator]();

  const call = async (resource: string, method: string, all: unknown[]): Promise<unknown> => {
    const params = endpoints.get(`${resource}.${method}`)?.params ?? [];
    const count = params.filter((p) => p.in === 'path').length;
    const args = Array.from({ length: count }, (_, i) => all[i] ?? null);
    const rest = all[count];
    const raw = params.some((p) => p.name === 'request_data');
    if (raw && rest !== undefined) args.push(rest);
    const request = { resource: pyName(resource), method: pyName(method), args, kwargs: raw ? {} : (rest ?? {}) };
    child.stdin.write(`${JSON.stringify(request)}\n`);
    const line = await answers.next();
    if (line.done) throw new Error('Python stopped');
    const answer = JSON.parse(line.value) as { value?: unknown; error?: string };
    if (answer.error !== undefined) throw new Error(answer.error);
    return answer.value ?? undefined;
  };

  const resource = (name: string) => new Proxy({}, { get: (_, method: string) => (...args: unknown[]) => call(name, method, args) });
  const dolibarr = new Proxy({}, { get: (_, name: string) => resource(name) }) as Dolibarr;
  return { dolibarr, stop: () => child.stdin.end() };
}

// One after the other: only the invoice with the highest number can be deleted.
for (const mode of ['sync', 'async']) {
  test(`every endpoint answers successfully in Python (${mode})`, { skip: needsWrites }, async (t) => {
    const { dolibarr, stop } = python(mode);
    try {
      await checkEveryEndpoint(t, dolibarr);
    } finally {
      stop();
    }
  });
}
