import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Dolibarr, type Facture, type Page, type Societe, type SuccessResponse } from '../../src/index.ts';
import { fakeFetch, json } from './helpers.ts';

function setup(...responses: Response[]) {
  const { fetch, calls } = fakeFetch(...responses);
  return { dolibarr: new Dolibarr({ url: 'http://localhost:3000', apiKey: 'k', fetch }), calls };
}

const BASE = 'http://localhost:3000/api/index.php';

test('reads one record', async () => {
  const { dolibarr, calls } = setup(json({ id: '42', ref: 'FA-1' }));
  const invoice = await dolibarr.invoices.get(42);
  assert.equal(invoice.ref, 'FA-1');
  assert.equal(calls[0]?.init.method, 'GET');
  assert.equal(calls[0]?.url.href, `${BASE}/invoices/42`);
});

test('creates a record', async () => {
  const { dolibarr, calls } = setup(json(7));
  assert.equal(await dolibarr.thirdparties.create({ name: 'ACME', client: 1 }), 7);
  assert.equal(calls[0]?.init.method, 'POST');
  assert.equal(calls[0]?.url.href, `${BASE}/thirdparties`);
  assert.equal(calls[0]?.init.body, '{"name":"ACME","client":1}');
});

test('sends named body parameters', async () => {
  const { dolibarr, calls } = setup(json('ok'));
  await dolibarr.documents.upload({ filename: 'a.txt', modulepart: 'invoice', ref: 'FA-1', filecontent: 'x' });
  assert.equal(calls[0]?.url.href, `${BASE}/documents/upload`);
  assert.deepEqual(JSON.parse(calls[0]?.init.body as string), {
    filename: 'a.txt',
    modulepart: 'invoice',
    ref: 'FA-1',
    filecontent: 'x',
  });
});

test('passes request options through', async () => {
  const { dolibarr, calls } = setup(json({}), json(1));
  await dolibarr.invoices.get(1, undefined, { headers: { 'X-A': '1' } });
  await dolibarr.thirdparties.create({ name: 'A' }, { headers: { 'X-A': '2' } });
  assert.deepEqual(calls.map((c) => c.headers.get('X-A')), ['1', '2']);
});

test('reads one page with totals', async () => {
  const page = { data: [], pagination: { total: 0, page: 0, page_count: 0, limit: 5 } };
  const { dolibarr, calls } = setup(json(page));
  assert.deepEqual(await dolibarr.products.listPage({ limit: 5 }), page);
  assert.equal(calls[0]?.url.search, '?limit=5&pagination_data=1');
});

test('iterates with page totals where supported', async () => {
  const page = (id: number, n: number) =>
    json({ data: [{ id }], pagination: { total: 2, page: n, page_count: 2, limit: 1 } });
  const { dolibarr, calls } = setup(page(1, 0), page(2, 1));
  const products = await Array.fromAsync(dolibarr.products.iterate({ limit: 1 }));
  assert.deepEqual(products.map((p) => p.id), [1, 2]);
  assert.equal(calls.length, 2);
});

test('iterates plain lists', async () => {
  const { dolibarr } = setup(json([{ id: 1 }]), json([]));
  assert.equal((await Array.fromAsync(dolibarr.users.iterate())).length, 1);
});

const notFound = (message: string) => json({ error: { code: 404, message: `Not Found: ${message}` } }, 404);
const NO_DOCUMENTS = 'Search for modulepart invoice with Id 1 or Ref FA-1 does not return any document.';

test('iterates nothing where Dolibarr answers 404 for an empty list', async () => {
  for (const [key, message] of [
    ['thirdparties', 'No third parties found'],
    ['thirdparties', 'No customers found'],
    ['webhook', 'Targets not found'],
  ] as const) {
    const { dolibarr } = setup(notFound(message));
    assert.deepEqual(await Array.fromAsync<unknown>(dolibarr[key].iterate()), [], message);
  }
  const { dolibarr } = setup(notFound(NO_DOCUMENTS));
  assert.deepEqual(await Array.fromAsync(dolibarr.documents.iterate({ modulepart: 'invoice', id: 1 })), []);
});

test('iterates documents past pages emptied by the content_type filter', async () => {
  const { dolibarr, calls } = setup(json([]), json({ 3: { name: 'a' } }), notFound(NO_DOCUMENTS));
  const query = { modulepart: 'invoice', id: 1, content_type: 'application/pdf' };
  assert.deepEqual(await Array.fromAsync(dolibarr.documents.iterate(query)), [{ name: 'a' }]);
  assert.equal(calls.length, 3);
});

test('still reports other 404 errors while iterating', async () => {
  const { dolibarr } = setup(notFound('Invoice not found'));
  await assert.rejects(Array.fromAsync(dolibarr.documents.iterate({ modulepart: 'invoice', id: 1 })), /Invoice not found/);
});

test('calls custom endpoints', async () => {
  const { dolibarr, calls } = setup(json(1));
  await dolibarr.request('POST', '/mymodule/things', { query: { limit: 5 }, body: { a: 1 }, headers: { 'X-A': '1' } });
  assert.equal(calls[0]?.url.href, `${BASE}/mymodule/things?limit=5`);
  assert.equal(calls[0]?.init.method, 'POST');
  assert.equal(calls[0]?.init.body, '{"a":1}');
  assert.equal(calls[0]?.headers.get('X-A'), '1');
});

test('rejects custom paths that would address something else', async () => {
  const { dolibarr, calls } = setup();
  for (const path of ['mymodule', '/a?x=1', '/a#b', '/a/../b', '/a/./b', '/a/%2e%2e/b']) {
    await assert.rejects(dolibarr.request('GET', path), TypeError, path);
  }
  assert.equal(calls.length, 0);
});

test('never sends a request for an empty id', async () => {
  const { dolibarr, calls } = setup();
  await assert.rejects(async () => dolibarr.thirdparties.delete(''), TypeError);
  await assert.rejects(dolibarr.thirdparties.delete(''), TypeError);
  assert.equal(calls.length, 0);
});

// Compile-time checks, verified by `npm run typecheck`.
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
type Result<F extends (...args: never[]) => Promise<unknown>> = Awaited<ReturnType<F>>;
const types: [
  Equal<Result<Dolibarr['invoices']['get']>, Facture>,
  Equal<Result<Dolibarr['invoices']['list']>, Facture[]>,
  Equal<Result<Dolibarr['invoices']['listPage']>, Page<Facture>>,
  Equal<Result<Dolibarr['thirdparties']['get']>, Societe>,
  Equal<Result<Dolibarr['thirdparties']['delete']>, SuccessResponse>,
] = [true, true, true, true, true];
void types;

export async function typeErrors(dolibarr: Dolibarr): Promise<void> {
  // @ts-expect-error required query
  await dolibarr.documents.download();
  // @ts-expect-error unknown query parameter
  await dolibarr.invoices.list({ limitt: 5 });
  // @ts-expect-error missing id
  await dolibarr.invoices.get();
}
