import { resolveConfig, type DolibarrConfig } from '../../src/config.ts';
import { HttpClient } from '../../src/http.ts';

export interface RecordedCall {
  url: URL;
  init: RequestInit;
  headers: Headers;
}

export const API_KEY = 'geheim-1234';

export const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

/** Answers calls with the given responses in order and records every request. */
export function fakeFetch(...responses: Response[]): { fetch: typeof fetch; calls: RecordedCall[] } {
  const calls: RecordedCall[] = [];
  const fake = async (input: string | URL | Request, init: RequestInit = {}): Promise<Response> => {
    calls.push({ url: new URL(String(input)), init, headers: new Headers(init.headers) });
    const response = responses.shift();
    if (!response) throw new Error('fakeFetch: no response left');
    return response;
  };
  return { fetch: fake as typeof fetch, calls };
}

export function httpClient(responses: Response[], config: Partial<DolibarrConfig> = {}) {
  const { fetch, calls } = fakeFetch(...responses);
  const client = new HttpClient(resolveConfig({ url: 'http://localhost:3000', apiKey: API_KEY, fetch, ...config }));
  return { client, calls };
}
