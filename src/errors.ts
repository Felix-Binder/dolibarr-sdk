import type { HttpMethod } from './http.ts';

/** Base class of all errors thrown for a failed request. */
export class DolibarrError extends Error {
  override name = 'DolibarrError';
  readonly method: HttpMethod;
  readonly path: string;

  constructor(method: HttpMethod, path: string, detail: string, options?: ErrorOptions) {
    super(`${method} ${path}: ${detail}`, options);
    this.method = method;
    this.path = path;
  }
}

/** Dolibarr answered, but with an error or with something that is not JSON. */
export class DolibarrApiError extends DolibarrError {
  override name = 'DolibarrApiError';
  /** HTTP status. Can be 200, e.g. for the HTML page shown while the API module is disabled. */
  readonly status: number;
  /** Parsed JSON body, or the raw text. */
  readonly body: unknown;

  constructor(method: HttpMethod, path: string, status: number, body: unknown) {
    super(method, path, `${status} ${describe(body)}`.trimEnd());
    this.status = status;
    this.body = body;
  }
}

/** No usable answer from the server: network failure or timeout. */
export class DolibarrConnectionError extends DolibarrError {
  override name = 'DolibarrConnectionError';
  readonly timeout: boolean;

  constructor(method: HttpMethod, path: string, detail: string, timeout: boolean, cause: unknown) {
    super(method, path, detail, { cause });
    this.timeout = timeout;
  }
}

function describe(body: unknown): string {
  const error = (body as { error?: Record<string, unknown> } | null | undefined)?.error;
  if (typeof error?.message === 'string') {
    const details = Object.entries(error).flatMap(([key, value]) => (/^\d+$/.test(key) && value ? [String(value)] : []));
    return details.length > 0 ? `${error.message} (${[...new Set(details)].join(', ')})` : error.message;
  }
  if (typeof body !== 'string') return '';
  const text = body.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return text.length > 300 ? `${text.slice(0, 300)}…` : text;
}
