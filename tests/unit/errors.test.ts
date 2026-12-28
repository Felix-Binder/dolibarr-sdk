import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { test } from 'node:test';
import { inspect } from 'node:util';
import { DolibarrApiError, DolibarrConnectionError, DolibarrError } from '../../src/errors.ts';
import { API_KEY, httpClient, json } from './helpers.ts';

const GET = { method: 'GET', path: '/products/1' } as const;

async function failure(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  assert.fail('expected a rejection');
}

async function apiError(response: Response): Promise<DolibarrApiError> {
  const error = await failure(httpClient([response]).client.request(GET));
  assert.ok(error instanceof DolibarrApiError, inspect(error));
  assert.ok(error instanceof DolibarrError);
  assert.equal(error.method, 'GET');
  assert.equal(error.path, '/products/1');
  return error;
}

const html = (text: string, status: number): Response =>
  new Response(text, { status, headers: { 'Content-Type': 'text/html; charset=UTF-8' } });

test('maps a JSON error', async () => {
  const body = { error: { code: 404, message: 'Not Found' }, debug: {} };
  const error = await apiError(json(body, 404));
  assert.equal(error.name, 'DolibarrApiError');
  assert.equal(error.status, 404);
  assert.equal(error.message, 'GET /products/1: 404 Not Found');
  assert.deepEqual(error.body, body);
});

test('shows the details Dolibarr adds to a message', async () => {
  // RestException puts its details next to code and message, under numeric keys.
  const body = { error: { code: 500, message: 'Error creating MO', 0: 'ErrorBadBom', 1: '', 2: 'ErrorBadBom', 3: 'Second' } };
  const error = await apiError(json(body, 500));
  assert.equal(error.message, 'GET /products/1: 500 Error creating MO (ErrorBadBom, Second)');
});

test('maps a plain text error', async () => {
  const text = 'API not found (failed to include API file)';
  const error = await apiError(html(text, 501));
  assert.equal(error.status, 501);
  assert.equal(error.message, `GET /products/1: 501 ${text}`);
  assert.equal(error.body, text);
});

test('treats a successful HTML answer as an error', async () => {
  const error = await apiError(html('Module Api not enabled<br>', 200));
  assert.equal(error.status, 200);
  assert.match(error.message, /Module Api not enabled/);
});

test('treats broken JSON as an error', async () => {
  const response = new Response('{"a":', { headers: { 'Content-Type': 'application/json' } });
  assert.equal((await apiError(response)).status, 200);
});

test('handles an error without a body', async () => {
  const error = await apiError(new Response(null, { status: 500 }));
  assert.equal(error.status, 500);
  assert.equal(error.message, 'GET /products/1: 500');
});

test('shortens long error pages in the message but keeps the body', async () => {
  const error = await apiError(html('x'.repeat(5000), 500));
  assert.ok(error.message.length < 400);
  assert.equal((error.body as string).length, 5000);
});

test('maps network failures', async () => {
  const cause = new TypeError('fetch failed');
  const { client } = httpClient([], { fetch: () => Promise.reject(cause) });
  const error = await failure(client.request(GET));
  assert.ok(error instanceof DolibarrConnectionError);
  assert.equal(error.timeout, false);
  assert.equal(error.cause, cause);
});

const hanging: typeof fetch = (_, init) =>
  new Promise((_resolve, reject) => {
    const keepAlive = setTimeout(() => {}, 5000);
    init?.signal?.addEventListener('abort', () => {
      clearTimeout(keepAlive);
      reject(init.signal?.reason);
    });
  });

test('maps a timeout', async () => {
  const { client } = httpClient([], { fetch: hanging });
  const error = await failure(client.request(GET, { timeoutMs: 10 }));
  assert.ok(error instanceof DolibarrConnectionError);
  assert.equal(error.timeout, true);
  assert.match(error.message, /10 ms/);
});

test('uses the client timeout by default', async () => {
  const { client } = httpClient([], { fetch: hanging, timeoutMs: 10 });
  const error = await failure(client.request(GET));
  assert.ok(error instanceof DolibarrConnectionError && error.timeout);
});

test('applies the timeout while reading the body', async () => {
  const stalled: typeof fetch = async (_, init) =>
    new Response(
      new ReadableStream({
        start(controller) {
          const keepAlive = setTimeout(() => {}, 5000);
          init?.signal?.addEventListener('abort', () => {
            clearTimeout(keepAlive);
            controller.error(init.signal?.reason);
          });
        },
      }),
    );
  const { client } = httpClient([], { fetch: stalled });
  const error = await failure(client.request(GET, { timeoutMs: 10 }));
  assert.ok(error instanceof DolibarrConnectionError && error.timeout);
});

test('rethrows the reason of the caller', async () => {
  const { client } = httpClient([], { fetch: hanging });
  const controller = new AbortController();
  const reason = new Error('user left');
  const pending = failure(client.request(GET, { signal: controller.signal }));
  controller.abort(reason);
  assert.equal(await pending, reason);
});

test('never exposes the API key', async () => {
  const { client } = httpClient([json({ error: { code: 401, message: 'Unauthorized' } }, 401)]);
  const error = await failure(client.request(GET));
  const dump = inspect(error, { depth: 10, showHidden: true }) + inspect(client, { depth: 10, showHidden: true });
  assert.ok(!dump.includes(API_KEY));
});

test('never retries', async () => {
  const { client, calls } = httpClient([json({}, 503), json(1)]);
  await failure(client.request(GET));
  assert.equal(calls.length, 1);
});

test('does not follow redirects, so that the key stays on the configured server', async () => {
  const received: string[] = [];
  const other = createServer((req, res) => {
    received.push(`${req.method} ${req.headers.dolapikey}`);
    res.end('[]');
  });
  await once(other.listen(0), 'listening');
  const target = `http://localhost:${(other.address() as AddressInfo).port}/moved`;
  const origin = createServer((_, res) => res.writeHead(302, { Location: target }).end());
  await once(origin.listen(0), 'listening');
  try {
    const url = `http://127.0.0.1:${(origin.address() as AddressInfo).port}`;
    const { client } = httpClient([], { url, fetch: globalThis.fetch });
    const error = await failure(client.request({ method: 'POST', path: '/invoices', body: {} }));
    assert.ok(error instanceof DolibarrApiError);
    assert.equal(error.status, 302);
    assert.ok(error.message.includes(target), error.message);
    assert.deepEqual(received, []);
  } finally {
    origin.closeAllConnections();
    other.closeAllConnections();
    origin.close();
    other.close();
  }
});
