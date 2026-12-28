import { Dolibarr } from '../../src/index.ts';

export const url = process.env.DOLIBARR_URL ?? 'http://localhost:3000';
export const apiKey = process.env.DOLIBARR_API_KEY;
export const allowWrites = process.env.DOLIBARR_TEST_ALLOW_WRITES === '1';

export const needsKey = apiKey ? false : 'DOLIBARR_API_KEY is not set';
export const needsWrites = needsKey || (allowWrites ? false : 'DOLIBARR_TEST_ALLOW_WRITES is not 1');

export const connect = (): Dolibarr => new Dolibarr({ url, apiKey, timeoutMs: 60_000 });
