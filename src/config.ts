export interface DolibarrConfig {
  /** Address of the Dolibarr installation, with or without `/api/index.php`. */
  url: string;
  /** API key of a Dolibarr user. Optional only for `auth.login`. */
  apiKey?: string;
  /** Entity to work in when the multi-company module is used. */
  entity?: number;
  /** Time limit per request in milliseconds. Default: 30000. */
  timeoutMs?: number;
  /** Extra headers sent with every request. */
  headers?: Record<string, string>;
  /** Replacement for the built-in `fetch`, e.g. for a proxy or tests. */
  fetch?: typeof fetch;
}

export interface ResolvedConfig {
  baseUrl: string;
  apiKey?: string;
  entity?: number;
  timeoutMs: number;
  headers: Record<string, string>;
  fetch: typeof fetch;
}

const API_PATH = '/api/index.php';

export function resolveConfig(config: DolibarrConfig): ResolvedConfig {
  const url = URL.parse(config.url);
  if (!url || !/^https?:$/.test(url.protocol)) {
    throw new TypeError('Dolibarr: "url" must be an absolute http(s) address, e.g. https://erp.example.com');
  }
  if (url.username || url.password) {
    throw new TypeError('Dolibarr: "url" must not contain credentials, use "headers" for basic auth');
  }
  const apiKey = config.apiKey?.trim();
  if (apiKey && !/^[\x21-\x7e]+$/.test(apiKey)) {
    throw new TypeError('Dolibarr: "apiKey" contains invalid characters');
  }
  const root = (url.origin + url.pathname).replace(/\/+$/, '');
  return {
    baseUrl: root.endsWith(API_PATH) ? root : root + API_PATH,
    apiKey,
    entity: config.entity,
    timeoutMs: config.timeoutMs ?? 30_000,
    headers: { ...config.headers },
    fetch: config.fetch ?? globalThis.fetch,
  };
}
