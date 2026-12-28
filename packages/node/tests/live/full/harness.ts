import { randomUUID } from 'node:crypto';
import type { Dolibarr } from '../../../src/index.ts';
import { loadManifest, type ManifestRoute } from '../../../../../tools/generate/manifest.ts';
import { buildModel } from '../../../../../tools/generate/naming.ts';
import { fieldType, returnType } from '../../../../../tools/generate/types.ts';

export interface Outcome {
  ok: boolean;
  error?: string;
}

const manifest = loadManifest();
const entities = new Set(Object.keys(manifest.entities));
export const endpoints = new Map<string, ManifestRoute>(
  buildModel(manifest).flatMap((r) => r.methods.map((m) => [`${r.key}.${m.name}`, m.route] as const)),
);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Compares a real answer with the type the SDK promises. */
function typeErrors(type: string, value: unknown): string[] {
  if (type === 'unknown') return [];
  if (type === 'void') return value === undefined ? [] : [`expected nothing, got ${typeof value}`];
  if (type.endsWith(' | false')) return value === false ? [] : typeErrors(type.slice(0, -8), value);
  if (type.endsWith('[]')) {
    if (!Array.isArray(value)) return [`expected a list, got ${JSON.stringify(value)?.slice(0, 80)}`];
    return [...new Set(value.flatMap((v) => typeErrors(type.slice(0, -2), v)))];
  }
  if (type === 'number | string') return ['number', 'string'].includes(typeof value) ? [] : [`expected ${type}`];
  if (type === 'number' || type === 'string') {
    return typeof value === type ? [] : [`expected ${type}, got ${JSON.stringify(value)?.slice(0, 80)}`];
  }
  if (!isObject(value)) return [`expected ${type}, got ${JSON.stringify(value)?.slice(0, 80)}`];
  if (!entities.has(type)) return Object.keys(value).length > 0 ? [] : [`expected ${type}, got {}`];

  return Object.entries(value).flatMap(([field, v]) => {
    const php = manifest.entities[type]![field];
    if (!php || v === null || v === undefined) return [];
    const expected = fieldType(php, entities, field).replace(/ \| null$/, '');
    if (expected === 'unknown') return [];
    if (expected.endsWith('[]')) return Array.isArray(v) ? [] : [`${type}.${field}: expected a list`];
    if (entities.has(expected)) return isObject(v) ? [] : [`${type}.${field}: expected ${expected}, got ${typeof v}`];
    return expected.split(' | ').includes(typeof v) ? [] : [`${type}.${field}: ${expected}, got ${Array.isArray(v) ? 'list' : typeof v}`];
  });
}

/** Dolibarr sometimes answers with status 200 and an empty record when there is nothing to return. */
function isEmptyAnswer(value: unknown): boolean {
  if (value === null || value === '') return true;
  if (Array.isArray(value)) return value.length === 0;
  return isObject(value) && (Object.keys(value).length === 0 || ('id' in value && value.id === null));
}

/** Records every call. Failures do not throw, so that one of them cannot hide the rest. */
export class Recorder {
  readonly outcomes = new Map<string, Outcome>();
  readonly mismatches = new Map<string, Set<string>>();
  /** Endpoints that never answered with any content. */
  readonly empty = new Set<string>();
  readonly leftovers: string[] = [];
  readonly prefix = `sdk${randomUUID().slice(0, 6)}`;
  readonly now = Math.floor(Date.now() / 1000);
  #cleanups: { label: string; remove: () => Promise<unknown> }[] = [];
  #lastError: string | undefined;

  wrap(dolibarr: Dolibarr): Dolibarr {
    return new Proxy(dolibarr, {
      get: (target, key: string) => {
        const resource = Reflect.get(target, key, target) as Record<string, unknown>;
        if (!isObject(resource)) return resource;
        return new Proxy(resource, {
          get: (r, name: string) => {
            const method = Reflect.get(r, name, r) as (...args: unknown[]) => Promise<unknown>;
            return (...args: unknown[]) => this.#run(`${key}.${name}`, () => method.apply(r, args));
          },
        });
      },
    });
  }

  async #run(id: string, call: () => Promise<unknown>): Promise<unknown> {
    this.#lastError = undefined;
    try {
      const value = await call();
      const path = endpoints.get(id)?.path ?? '';
      if (path.endsWith('}') && endpoints.get(id)?.verb === 'GET' && isEmptyAnswer(value)) throw new Error('empty record with status 200');
      if (!isEmptyAnswer(value)) this.empty.delete(id);
      else if (!this.outcomes.get(id)?.ok) this.empty.add(id);
      this.outcomes.set(id, { ok: true });
      const route = endpoints.get(id);
      const wrong = route ? typeErrors(returnType(route, entities), value) : [];
      if (wrong.length > 0) this.mismatches.set(id, new Set([...(this.mismatches.get(id) ?? []), ...wrong]));
      return value;
    } catch (error) {
      this.#lastError = String(error);
      if (!this.outcomes.get(id)?.ok) this.outcomes.set(id, { ok: false, error: this.#lastError });
      return undefined;
    }
  }

  /** Deletes a record at the end, in reverse order of creation. */
  own(label: string, id: unknown, remove: () => Promise<unknown>): void {
    if (id !== undefined) this.#cleanups.push({ label: `${label} ${String(id)}`, remove });
  }

  async cleanUp(): Promise<void> {
    for (const { label, remove } of this.#cleanups.reverse()) {
      await remove();
      if (this.#lastError && !this.#lastError.includes(': 404 ')) this.leftovers.push(`${label}: ${this.#lastError}`);
    }
  }
}
