import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildPath } from '../../src/http.ts';
import { API_KEY, httpClient, json } from './helpers.ts';

test('buildPath encodes values completely', () => {
  assert.equal(buildPath('/invoices/ref/{ref}', { ref: 'RE 24-001ä' }), '/invoices/ref/RE%2024-001%C3%A4');
});

test('buildPath fills several placeholders and keeps $ patterns', () => {
  assert.equal(buildPath('/a/{id}/b/{type}', { id: 1, type: '$&' }), '/a/1/b/%24%26');
});

for (const id of ['', ' ', '.', '..', '42/lines/7', undefined, null, NaN]) {
  test(`buildPath rejects ${String(id) || 'an empty string'} (${typeof id})`, () => {
    assert.throws(() => buildPath('/thirdparties/{id}', { id: id as never }), TypeError);
  });
}

test('sends key and entity as headers only', async () => {
  const { client, calls } = httpClient([json({ ok: 1 })], { entity: 2 });
  assert.deepEqual(await client.request({ method: 'GET', path: '/status' }), { ok: 1 });
  const [call] = calls;
  assert.equal(call?.url.href, 'http://localhost:3000/api/index.php/status');
  assert.equal(call?.init.method, 'GET');
  assert.equal(call?.headers.get('DOLAPIKEY'), API_KEY);
  assert.equal(call?.headers.get('DOLAPIENTITY'), '2');
  assert.equal(call?.headers.get('Accept'), 'application/json');
});

test('omits key and entity headers when not configured', async () => {
  const { client, calls } = httpClient([json(1)], { apiKey: undefined });
  await client.request({ method: 'GET', path: '/status' });
  assert.equal(calls[0]?.headers.has('DOLAPIKEY'), false);
  assert.equal(calls[0]?.headers.has('DOLAPIENTITY'), false);
});

test('serializes the query', async () => {
  const { client, calls } = httpClient([json([])]);
  const s = "(t.ref:like:'SO-%')";
  await client.request({
    method: 'GET',
    path: '/orders',
    query: { limit: 5, page: 0, a: undefined, b: null, c: true, d: false, s },
  });
  assert.deepEqual(Object.fromEntries(calls[0]!.url.searchParams), { limit: '5', page: '0', c: '1', d: '0', s });
});

test('sends a JSON body with its content type', async () => {
  const { client, calls } = httpClient([json(7)]);
  assert.equal(await client.request({ method: 'POST', path: '/orders', body: { a: 1 } }), 7);
  assert.equal(calls[0]?.init.body, '{"a":1}');
  assert.equal(calls[0]?.headers.get('Content-Type'), 'application/json');
});

test('sends neither body nor content type without a body', async () => {
  const { client, calls } = httpClient([json(1)]);
  await client.request({ method: 'POST', path: '/orders/1/validate' });
  assert.equal(calls[0]?.init.body, undefined);
  assert.equal(calls[0]?.headers.has('Content-Type'), false);
});

test('returns undefined for an empty response', async () => {
  const { client } = httpClient([new Response(null, { status: 204 }), new Response('')]);
  assert.equal(await client.request({ method: 'DELETE', path: '/x' }), undefined);
  assert.equal(await client.request({ method: 'DELETE', path: '/x' }), undefined);
});

for (const value of [0, false, null, '']) {
  test(`keeps JSON ${JSON.stringify(value)}`, async () => {
    const { client } = httpClient([json(value)]);
    assert.equal(await client.request({ method: 'GET', path: '/x' }), value);
  });
}

test('request headers override config headers but never the key', async () => {
  const { client, calls } = httpClient([json(1)], { headers: { 'X-A': 'config', 'X-B': 'config' } });
  await client.request({ method: 'GET', path: '/x' }, { headers: { 'x-a': 'request', dolapikey: 'other' } });
  assert.equal(calls[0]?.headers.get('X-A'), 'request');
  assert.equal(calls[0]?.headers.get('X-B'), 'config');
  assert.equal(calls[0]?.headers.get('DOLAPIKEY'), API_KEY);
});
