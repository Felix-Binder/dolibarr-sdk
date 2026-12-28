import { resolveConfig, type DolibarrConfig } from './config.ts';
import { DolibarrResources } from './generated/index.ts';
import { HttpClient, type HttpMethod, type RequestOptions } from './http.ts';

export interface CustomRequest extends RequestOptions {
  query?: object;
  body?: unknown;
}

/** Client for the REST API of one Dolibarr installation. */
export class Dolibarr extends DolibarrResources {
  readonly #http: HttpClient;

  constructor(config: DolibarrConfig) {
    const http = new HttpClient(resolveConfig(config));
    super(http);
    this.#http = http;
  }

  /** Calls any endpoint, e.g. one of a custom module: `request('GET', '/mymodule/things')`. */
  async request<T = unknown>(method: HttpMethod, path: string, custom: CustomRequest = {}): Promise<T> {
    if (!/^\/[^?#]*$/.test(path) || path.split('/').some((segment) => /^(\.|%2e){1,2}$/i.test(segment))) {
      throw new TypeError('Dolibarr: "path" must start with "/" and must not contain "?", "#", "." or ".." segments');
    }
    const { query, body, ...options } = custom;
    return this.#http.request<T>({ method, path, query, body }, options);
  }
}
