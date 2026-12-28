import assert from 'node:assert/strict';
import { test } from 'node:test';
import { paginate, type Page, type PageQuery } from '../../src/pagination.ts';

function source<T>(pages: T[]) {
  const queries: PageQuery[] = [];
  const fetchPage = async (query: PageQuery): Promise<T> => {
    queries.push(query);
    return pages[queries.length - 1]!;
  };
  return { fetchPage, queries };
}

const page = (data: number[], pageNumber: number, pageCount: number): Page<number> => ({
  data,
  pagination: { total: 9, page: pageNumber, page_count: pageCount, limit: 2 },
});

test('follows page_count', async () => {
  const { fetchPage, queries } = source([page([1, 2], 0, 3), page([3, 4], 1, 3), page([5], 2, 3)]);
  assert.deepEqual(await Array.fromAsync(paginate<number, PageQuery>(fetchPage, { limit: 2 })), [1, 2, 3, 4, 5]);
  assert.deepEqual(queries.map((q) => q.page), [0, 1, 2]);
});

test('does not stop at an empty page in the middle', async () => {
  const { fetchPage } = source([page([1], 0, 3), page([], 1, 3), page([5], 2, 3)]);
  assert.deepEqual(await Array.fromAsync(paginate<number, PageQuery>(fetchPage, { limit: 2 })), [1, 5]);
});

test('reads plain lists until an empty page', async () => {
  const { fetchPage, queries } = source([[1, 2], [3], [4], []]);
  assert.deepEqual(await Array.fromAsync(paginate<number, PageQuery>(fetchPage, { limit: 2 })), [1, 2, 3, 4]);
  assert.equal(queries.length, 4);
});

test('keeps filters, starts at the given page and defaults to 100 per page', async () => {
  const { fetchPage, queries } = source<number[]>([[]]);
  await Array.fromAsync(paginate(fetchPage, { page: 2, sortfield: 't.ref' }));
  assert.deepEqual(queries, [{ page: 2, limit: 100, sortfield: 't.ref' }]);
});

test('fetches nothing more after break', async () => {
  const { fetchPage, queries } = source([[1, 2], [3]]);
  for await (const _ of paginate<number, PageQuery>(fetchPage, { limit: 2 })) break;
  assert.equal(queries.length, 1);
});

for (const limit of [0, -1, 1.5, NaN]) {
  test(`rejects limit ${limit}`, async () => {
    const { fetchPage, queries } = source<number[]>([[]]);
    await assert.rejects(paginate<number, PageQuery>(fetchPage, { limit }).next(), RangeError);
    assert.equal(queries.length, 0);
  });
}

test('accepts lists that PHP sent as objects', async () => {
  const gaps = { 0: 1, 2: 3 } as unknown as number[];
  const paged = source([{ ...page([], 0, 1), data: gaps }]);
  assert.deepEqual(await Array.fromAsync(paginate<number, PageQuery>(paged.fetchPage)), [1, 3]);
  const plain = source([gaps, []]);
  assert.deepEqual(await Array.fromAsync(paginate<number, PageQuery>(plain.fetchPage)), [1, 3]);
});
