import { readFileSync } from 'node:fs';
import type { HttpMethod } from '../../src/http.ts';

export interface ManifestParam {
  name: string;
  in: 'path' | 'query' | 'body';
  type: string;
  required: boolean;
}

export interface ManifestRoute {
  /** PHP class, e.g. `Invoices`. */
  resource: string;
  /** PHP method, e.g. `postLine`. */
  method: string;
  verb: HttpMethod;
  path: string;
  public: boolean;
  params: ManifestParam[];
  /** PHP return type. */
  returns: string;
}

/** Output of `tools/extract-routes.php`. */
export interface Manifest {
  dolibarrVersion: string;
  routes: ManifestRoute[];
  /** PHP class → field → PHP type. */
  entities: Record<string, Record<string, string>>;
  missingEntities: string[];
}

export function parseManifest(json: string): Manifest {
  const manifest = JSON.parse(json) as Manifest;
  if (manifest.missingEntities.length > 0) {
    throw new Error(`Manifest lacks entity classes: ${manifest.missingEntities.join(', ')}`);
  }
  return manifest;
}

export function loadManifest(file = new URL('../../spec/dolibarr-23.0.3.json', import.meta.url)): Manifest {
  return parseManifest(readFileSync(file, 'utf8'));
}
