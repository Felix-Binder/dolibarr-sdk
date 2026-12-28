import type { ResolvedConfig } from './config.ts';
import { DolibarrApiError, DolibarrConnectionError } from './errors.ts';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE';
export type QueryValue = string | number | boolean | null | undefined;

export interface RequestOptions {
  /** Cancels the request. */
  signal?: AbortSignal;
  /** Overrides the time limit of the client, in milliseconds. */
  timeoutMs?: number;
  /** Extra headers for this request. */
  headers?: Record<string, string>;
}

export interface HttpRequest {
  method: HttpMethod;
  path: string;
  query?: object;
  body?: unknown;
}

/**
 * Fills the placeholders of a path. Empty values, dot segments and slashes are
 * rejected: the URL would address a different endpoint. Dolibarr decodes `%2F`
 * before routing, so encoding a slash does not help.
 */
export function buildPath(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value: unknown = params[name];
    const text = typeof value === 'string' || Number.isFinite(value) ? String(value) : '';
    if (text.trim() === '' || text === '.' || text === '..' || text.includes('/')) {
      throw new TypeError(`Dolibarr: invalid value for "${name}" in ${template}`);
    }
    return encodeURIComponent(text);
  });
}

function buildQuery(query: object = {}): string {
  const search = new URLSearchParams();
  for (const [name, value] of Object.entries(query) as [string, QueryValue][]) {
    if (value === undefined || value === null) continue;
    search.set(name, typeof value === 'boolean' ? String(Number(value)) : String(value));
  }
  return search.size > 0 ? `?${search}` : '';
}

export class HttpClient {
  readonly #config: ResolvedConfig;

  constructor(config: ResolvedConfig) {
    this.#config = config;
  }

  async request<T = unknown>(request: HttpRequest, options: RequestOptions = {}): Promise<T> {
    const { method, path } = request;
    const { status, ok, text } = await this.#send(request, options);
    if (ok && text === '') return undefined as T;
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      throw new DolibarrApiError(method, path, status, text);
    }
    if (!ok) throw new DolibarrApiError(method, path, status, body);
    return body as T;
  }

  async #send({ method, path, query, body }: HttpRequest, options: RequestOptions) {
    const url = this.#config.baseUrl + path + buildQuery(query);
    const timeoutMs = options.timeoutMs ?? this.#config.timeoutMs;
    const timeout = AbortSignal.timeout(timeoutMs);
    const init: RequestInit = {
      method,
      headers: this.#headers(body !== undefined, options.headers),
      body: body === undefined ? undefined : JSON.stringify(body),
      // Following a redirect would hand the API key to another server and turn POST into GET.
      redirect: 'manual',
      signal: options.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    };
    try {
      const response = await this.#config.fetch(url, init);
      const target = response.headers.get('Location');
      if (response.status >= 300 && response.status < 400 && target) {
        const text = `Redirect to ${target}. Set "url" to the final address.`;
        return { status: response.status, ok: false, text };
      }
      return { status: response.status, ok: response.ok, text: await response.text() };
    } catch (error) {
      if (options.signal?.aborted) throw options.signal.reason;
      if (timeout.aborted) {
        throw new DolibarrConnectionError(method, path, `no answer within ${timeoutMs} ms`, true, error);
      }
      throw new DolibarrConnectionError(method, path, 'connection failed', false, error);
    }
  }

  #headers(hasBody: boolean, extra?: Record<string, string>): Headers {
    const headers = new Headers({ Accept: 'application/json', ...this.#config.headers });
    for (const [name, value] of Object.entries(extra ?? {})) headers.set(name, value);
    if (hasBody) headers.set('Content-Type', 'application/json');
    if (this.#config.apiKey) headers.set('DOLAPIKEY', this.#config.apiKey);
    if (this.#config.entity !== undefined) headers.set('DOLAPIENTITY', String(this.#config.entity));
    return headers;
  }
}
