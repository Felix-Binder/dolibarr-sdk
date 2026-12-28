export { Dolibarr, type CustomRequest } from './client.ts';
export type { DolibarrConfig } from './config.ts';
export { DolibarrApiError, DolibarrConnectionError, DolibarrError } from './errors.ts';
export type * from './generated/index.ts';
export type { HttpMethod, QueryValue, RequestOptions } from './http.ts';
export { paginate, type Page, type PageQuery, type Pagination } from './pagination.ts';
export type {
  DocumentContent,
  EntityInput,
  LoginResponse,
  RawBody,
  StatusResponse,
  SuccessResponse,
} from './types.ts';
