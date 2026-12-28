/** Fields to create or update a record. Unknown fields, e.g. of custom modules, are allowed. */
export type EntityInput<T> = Partial<T>;

/** Free-form request body. */
export type RawBody = Record<string, unknown>;

/** Dolibarr's usual confirmation of an action. */
export interface SuccessResponse {
  success: { code: number; message?: string; [key: string]: unknown };
}

/** Answer of `auth.login`. */
export interface LoginResponse {
  success: { code: number; token: string; entity: number | string; message: string };
}

/** Answer of `status.get`. The optional fields are missing in production mode. */
export interface StatusResponse {
  success: {
    code: number;
    dolibarr_version: string;
    access_locked: string;
    environment?: string;
    timestamp_now_utc?: number;
    timestamp_php_tz?: string;
    date_tz?: string;
  };
}

/** A file, encoded as stated in `encoding` (Dolibarr uses base64). */
export interface DocumentContent {
  filename: string;
  'content-type': string;
  filesize: number | false;
  content: string;
  encoding: string;
  langcode?: string;
  template?: string | null;
}
