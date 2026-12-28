import { DolibarrApiError } from './errors.ts';

export interface Pagination {
  total: number;
  /** Zero-based number of this page. */
  page: number;
  page_count: number;
  limit: number;
}

export interface Page<T> {
  data: T[];
  pagination: Pagination;
}

export interface PageQuery {
  /** Records per page. */
  limit?: number;
  /** Zero-based page number. */
  page?: number;
}

/** PHP sends a list with gaps or custom keys as an object. */
const toArray = <T>(list: T[] | Record<string, T>): T[] => (Array.isArray(list) ? list : Object.values(list));

const isPage = <T>(result: T[] | Page<T>): result is Page<T> => !Array.isArray(result) && 'pagination' in result;

/**
 * Yields the records of all pages, one request per page.
 *
 * Dolibarr removes records the user may not read after it has cut the page, so a
 * short page does not mean the end. Plain lists are read until a page is empty.
 *
 * Some endpoints answer 404 after the last page. With `endMessage`, exactly the
 * 404 errors matching it end the iteration, and empty pages do not.
 */
export async function* paginate<T, Q extends PageQuery = PageQuery>(
  fetchPage: (query: Q) => Promise<T[] | Page<T>>,
  query?: Q,
  endMessage?: RegExp,
): AsyncGenerator<T, void, undefined> {
  const limit = query?.limit ?? 100;
  if (!Number.isInteger(limit) || limit < 1) {
    throw new RangeError('Dolibarr: "limit" must be a positive integer to iterate');
  }
  for (let page = query?.page ?? 0; ; page++) {
    let result: T[] | Page<T>;
    try {
      result = await fetchPage({ ...query, limit, page } as Q);
    } catch (error) {
      if (endMessage && error instanceof DolibarrApiError && error.status === 404 && endMessage.test(error.message)) return;
      throw error;
    }
    if (isPage(result)) {
      yield* toArray(result.data);
      if (page + 1 >= result.pagination.page_count) return;
    } else {
      const records = toArray(result);
      yield* records;
      if (records.length === 0 && !endMessage) return;
    }
  }
}
