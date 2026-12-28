# Dolibarr Node SDK Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ein typisiertes Node-SDK, das alle 577 REST-Endpunkte von Dolibarr 23.0.3 abdeckt.

**Architecture:** Ein kleiner handgeschriebener Kern (HTTP, Fehler, Pagination) trägt 49 generierte Bereichsklassen. Quelle ist ein eingechecktes JSON-Manifest, das Restlers Router im Container ausgibt. Ein Test vergleicht SDK und Manifest vollständig.

**Tech Stack:** TypeScript 7, Vitest 5, tsx, Prettier, eingebautes `fetch`.

**Spec:** `docs/superpowers/specs/2026-12-28-dolibarr-node-sdk-design.md`

> **Umgesetzt am 2026-12-28 mit Abweichungen:** Node 26/24 statt 22.12, `node:test` statt Vitest/tsx/Prettier, 63 statt 49 Entitäten (mit Belegzeilen), `/` in Pfadwerten wird abgelehnt statt kodiert. Maßgeblich sind Code und Entwurf.

## Global Constraints

- Arbeitsverzeichnis `dolibarrSDK`, Branch `feat/sdk-rewrite`. Nicht pushen, nicht veröffentlichen.
- `"type": "module"`, `"engines": { "node": ">=22.12" }`, `dependencies` bleibt leer.
- TypeScript `strict`, `noUncheckedIndexedAccess`, `module: nodenext`, `target: es2023`. Relative Importe enden auf `.js`.
- API-Key nur im Header `DOLAPIKEY`, nie in URL, Fehler oder `console.log(client)`.
- Keine automatischen Wiederholungen, auch nicht bei GET.
- `src/generated/**` nie von Hand ändern, nur über `npm run generate`.
- Keine Beschreibungstexte aus dem Dolibarr-Quellcode übernehmen.
- `.env` nicht lesen und keine Schlüssel in Dateien schreiben. Live-Tests lesen `DOLIBARR_URL`, `DOLIBARR_API_KEY`, `DOLIBARR_TEST_ALLOW_WRITES` aus der Umgebung.
- Unit-Tests laufen ohne Netzwerk.

## Review Focus

1. Leere ID, z. B. `thirdparties.delete('')`: `TypeError`, kein Aufruf eines anderen Endpunkts. Ebenso `.` und `..`, die eine URL auflösen würde (Task 2).
2. Sonderzeichen in Pfadwerten, z. B. Referenz `RE 24/001` oder Umlaute: vollständig kodiert (Task 2).
3. API-Modul abgeschaltet: Dolibarr antwortet mit Status 200 und HTML. Muss ein `DolibarrApiError` sein (Task 3).
4. API-Key in Fehlern oder Ausgaben: darf nirgends auftauchen (Task 3).
5. Kurze Listenseiten, weil Dolibarr Datensätze ohne Leserecht aussortiert: `iterate` darf nicht vorzeitig enden (Task 4).

## Dateien

| Datei | Aufgabe |
|---|---|
| `src/config.ts` | Konfiguration prüfen und URL normalisieren |
| `src/http.ts` | `HttpClient`, `buildPath` |
| `src/errors.ts` | Fehlerklassen |
| `src/pagination.ts` | `Page`, `paginate` |
| `src/client.ts`, `src/index.ts` | `Dolibarr`, öffentliche Exporte |
| `src/generated/entities.ts`, `resources/*.ts`, `index.ts` | generiert |
| `tools/extract-routes.php` | Manifest aus dem Container holen |
| `tools/generate/{manifest,naming,types,emit,cli}.ts` | Generator |
| `spec/dolibarr-23.0.3.json` | Manifest |
| `tests/unit/**`, `tests/live/**` | Tests |

---

### Task 1: Projektbasis und Konfiguration

**Files:**
- Create: `src/config.ts`, `src/index.ts`, `vitest.config.ts`, `.prettierrc.json`, `tests/unit/config.test.ts`
- Modify: `package.json`, `package-lock.json`, `tsconfig.json`, `docker-compose.yml` (Image `dolibarr/dolibarr:23.0.3`)
- Delete: alle bisherigen Dateien unter `src/` und `tests/`, `.eslintrc.json`

**Interfaces:**
- Produces:
  - `interface DolibarrConfig { url: string; apiKey?: string; entity?: number; timeoutMs?: number; headers?: Record<string, string>; fetch?: typeof fetch }`
  - `interface ResolvedConfig { baseUrl: string; apiKey?: string; entity?: number; timeoutMs: number; headers: Record<string, string>; fetch: typeof fetch }`
  - `resolveConfig(config: DolibarrConfig): ResolvedConfig`

- [ ] **Step 1: Branch anlegen und Werkzeuge einrichten.** Dev-Abhängigkeiten: `typescript@^7.1`, `vitest@^5.1`, `tsx`, `prettier`, `@types/node@^22`. Alle alten entfernen, auch `axios`. Skripte:

```json
{
  "build": "tsc -p tsconfig.json",
  "typecheck": "tsc -p tsconfig.json --noEmit",
  "test": "vitest run --project unit",
  "test:live": "vitest run --project live",
  "generate": "tsx tools/generate/cli.ts",
  "format": "prettier --write ."
}
```

`vitest.config.ts` definiert die Projekte `unit` (`tests/unit/**/*.test.ts`) und `live` (`tests/live/**/*.test.ts`, Timeout 60 s, Dateien parallel). `tsconfig.json` baut nur `src` nach `dist` mit Deklarationen. Prettier ignoriert `dist`, `spec` und `src/generated`.

- [ ] **Step 2: Fehlschlagenden Test schreiben**

```ts
const base = 'http://localhost:3000/api/index.php';
it.each([
  'http://localhost:3000',
  'http://localhost:3000/',
  'http://localhost:3000/api/index.php',
  'http://localhost:3000/api/index.php/',
])('normalisiert %s', (url) => expect(resolveConfig({ url }).baseUrl).toBe(base));

it('behält einen Unterordner', () =>
  expect(resolveConfig({ url: 'https://x.at/erp/' }).baseUrl).toBe('https://x.at/erp/api/index.php'));

it.each(['', 'localhost:3000', 'ftp://x.at'])('lehnt %j ab', (url) =>
  expect(() => resolveConfig({ url })).toThrow(TypeError));

it('setzt Standardwerte', () =>
  expect(resolveConfig({ url: base })).toMatchObject({ timeoutMs: 30000, headers: {} }));
```

- [ ] **Step 3: `npm test`**: FAIL, `resolveConfig` fehlt.
- [ ] **Step 4: `resolveConfig` in `src/config.ts` umsetzen**, Typen aus `src/index.ts` exportieren.
- [ ] **Step 5: `npm test && npm run build`**: PASS, `dist/index.js` und `dist/index.d.ts` existieren.
- [ ] **Step 6: Commit** `feat!: neue Projektbasis und Konfiguration`

---

### Task 2: HTTP-Kern

**Files:**
- Create: `src/http.ts`, `tests/unit/http.test.ts`, `tests/unit/helpers.ts`

**Interfaces:**
- Consumes: `ResolvedConfig`, `resolveConfig`
- Produces:
  - `type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'`
  - `type QueryValue = string | number | boolean | null | undefined`
  - `interface RequestOptions { signal?: AbortSignal; timeoutMs?: number; headers?: Record<string, string> }`
  - `interface HttpRequest { method: HttpMethod; path: string; query?: object; body?: unknown }`
  - `buildPath(template: string, params: Record<string, string | number>): string`
  - `class HttpClient { constructor(config: ResolvedConfig); request<T = unknown>(req: HttpRequest, options?: RequestOptions): Promise<T> }`
  - Testhilfe `fakeFetch(...responses: Response[]): { fetch: typeof fetch; calls: { url: string; init: RequestInit }[] }`

- [ ] **Step 1: Fehlschlagende Tests schreiben**

```ts
it('kodiert Pfadwerte', () =>
  expect(buildPath('/invoices/ref/{ref}', { ref: 'RE 24/001ä' })).toBe('/invoices/ref/RE%2024%2F001%C3%A4'));

it.each(['', '.', '..', undefined, null, NaN])('lehnt Pfadwert %j ab', (id) =>
  expect(() => buildPath('/thirdparties/{id}', { id: id as never })).toThrow(TypeError));

it('sendet Key und Entity nur als Header', async () => {
  // config: apiKey 'geheim', entity 2; Antwort: JSON {"ok":1}
  expect(await client.request({ method: 'GET', path: '/status' })).toEqual({ ok: 1 });
  expect(headers.get('DOLAPIKEY')).toBe('geheim');
  expect(headers.get('DOLAPIENTITY')).toBe('2');
  expect(headers.get('Accept')).toBe('application/json');
  expect(calls[0].url).toBe('http://localhost:3000/api/index.php/status');
});

it('baut die Query', async () => {
  // query { limit: 5, page: 0, a: undefined, b: null, c: true, d: false, s: "(t.ref:like:'SO-%')" }
  expect(Object.fromEntries(new URL(calls[0].url).searchParams)).toEqual({
    limit: '5', page: '0', c: '1', d: '0', s: "(t.ref:like:'SO-%')",
  });
});
```

Weitere Fälle: Body wird als JSON mit `Content-Type: application/json` gesendet. Ohne Body fehlen beide. Leere Antwort ergibt `undefined`. JSON `0`, `false` und `null` bleiben erhalten. `options.headers` überschreibt `config.headers`, aber nicht `DOLAPIKEY`.

- [ ] **Step 2: `npm test`**: FAIL.
- [ ] **Step 3: `buildPath` und `HttpClient` umsetzen.** Konfiguration in einem `#`-Feld halten. Fehlerbehandlung folgt in Task 3.
- [ ] **Step 4: `npm test`**: PASS.
- [ ] **Step 5: Commit** `feat: HTTP-Kern`

---

### Task 3: Fehler, Timeout, Abbruch

**Files:**
- Create: `src/errors.ts`, `tests/unit/errors.test.ts`
- Modify: `src/http.ts`, `src/index.ts`

**Interfaces:**
- Produces:
  - `class DolibarrError extends Error`
  - `class DolibarrApiError extends DolibarrError { status: number; method: HttpMethod; path: string; body: unknown }`
  - `class DolibarrConnectionError extends DolibarrError { method: HttpMethod; path: string; timeout: boolean }` mit `cause`

- [ ] **Step 1: Fehlschlagende Tests schreiben**

| Antwort | Erwartung |
|---|---|
| 404 `{"error":{"code":404,"message":"Not Found"},"debug":{}}` | `DolibarrApiError`, `status` 404, `message` `GET /products/1: 404 Not Found` |
| 501 Text `API not found (failed to include API file)` | `DolibarrApiError`, `status` 501, Text in `message` und `body` |
| 200 `text/html` `Module Api not enabled<br>` | `DolibarrApiError`, `status` 200 |
| 200 `application/json` mit kaputtem JSON | `DolibarrApiError` |
| 500 mit leerem Body | `DolibarrApiError`, `status` 500 |
| `fetch` wirft `TypeError('fetch failed')` | `DolibarrConnectionError`, `timeout` false, `cause` gesetzt |
| `timeoutMs: 10`, `fetch` hängt bis zum Abbruch | `DolibarrConnectionError`, `timeout` true |
| Aufrufer bricht per `signal` ab | genau `signal.reason` wird geworfen |

```ts
it('verrät den API-Key nicht', async () => {
  const error = await client.request({ method: 'GET', path: '/x' }).catch((e) => e);
  expect(inspect(error, { depth: 10 }) + inspect(client, { depth: 10 })).not.toContain('geheim');
});

it('wiederholt nichts', () => expect(calls).toHaveLength(1)); // nach einer 503-Antwort
```

- [ ] **Step 2: `npm test`**: FAIL.
- [ ] **Step 3: Umsetzen** mit `AbortSignal.any` und `AbortSignal.timeout`. Der Timeout gilt auch für das Lesen des Bodys.
- [ ] **Step 4: `npm test`**: PASS.
- [ ] **Step 5: Commit** `feat: Fehlerklassen, Timeout und Abbruch`

---

### Task 4: Pagination

**Files:**
- Create: `src/pagination.ts`, `tests/unit/pagination.test.ts`
- Modify: `src/index.ts`

**Interfaces:**
- Produces:
  - `interface Pagination { total: number; page: number; page_count: number; limit: number }`
  - `interface Page<T> { data: T[]; pagination: Pagination }`
  - `interface PageQuery { limit?: number; page?: number }`
  - `paginate<T, Q extends PageQuery>(fetchPage: (query: Q) => Promise<T[] | Page<T>>, query?: Q): AsyncGenerator<T, void, undefined>`

- [ ] **Step 1: Fehlschlagende Tests schreiben**

- `Page`-Antworten mit `page_count: 3`: Alle Elemente in Reihenfolge, genau 3 Aufrufe mit `page` 0, 1, 2.
- `Page`-Antworten, deren mittlere Seite leer ist: Seite 3 wird trotzdem geholt.
- Array-Antworten `[1,2]`, `[3]`, `[]` bei `limit: 2`: Ergebnis `[1,2,3]`, 3 Aufrufe. Eine kurze Seite beendet nicht, erst eine leere.
- `page: 2` startet bei Seite 2. Ohne `limit` wird 100 gesendet.
- `break` nach dem ersten Element: nur 1 Aufruf.
- `limit: 0` und `limit: -1`: `RangeError` beim ersten `next()`, kein Aufruf (Dolibarr teilt sonst durch 0).

- [ ] **Step 2: `npm test`**: FAIL.
- [ ] **Step 3: `paginate` umsetzen.**
- [ ] **Step 4: `npm test`**: PASS.
- [ ] **Step 5: Commit** `feat: Pagination`

---

### Task 5: Manifest

**Files:**
- Create: `tools/extract-routes.php` (fertig und getestet: `docs/superpowers/plans/2026-12-28-extract-routes.php` dorthin verschieben), `spec/dolibarr-23.0.3.json`, `tools/generate/manifest.ts`, `tests/unit/manifest.test.ts`

**Interfaces:**
- Produces:
  - `interface ManifestParam { name: string; in: 'path' | 'query' | 'body'; type: string; required: boolean }`
  - `interface ManifestRoute { resource: string; method: string; verb: HttpMethod; path: string; public: boolean; params: ManifestParam[]; returns: string }`
  - `interface Manifest { dolibarrVersion: string; routes: ManifestRoute[]; entities: Record<string, Record<string, string>>; missingEntities: string[] }`
  - `loadManifest(file?: string): Manifest`, Standard `spec/dolibarr-23.0.3.json`. Wirft, wenn `missingEntities` nicht leer ist.

- [ ] **Step 1: Fehlschlagenden Test schreiben**

```ts
const m = loadManifest();
expect(m.dolibarrVersion).toBe('23.0.3');
expect(m.routes).toHaveLength(577);
expect(new Set(m.routes.map((r) => r.resource)).size).toBe(49);
expect(Object.keys(m.entities)).toHaveLength(49);
expect(m.routes.filter((r) => r.public).map((r) => r.path)).toEqual(['/login', '/login']);
```

Dazu: Die Platzhalter jedes Pfads entsprechen genau seinen `path`-Parametern.

- [ ] **Step 2: `npm test`**: FAIL.
- [ ] **Step 3: Manifest erzeugen** (nur lesend) und `loadManifest` umsetzen:

```bash
docker exec -i dolibarr-dolibarr-1 php < tools/extract-routes.php > spec/dolibarr-23.0.3.json
```

- [ ] **Step 4: `npm test`**: PASS.
- [ ] **Step 5: Commit** `feat: Endpunkt-Manifest für Dolibarr 23.0.3`

---

### Task 6: Namen und Signaturen

**Files:**
- Create: `tools/generate/naming.ts`, `tests/unit/naming.test.ts`

**Interfaces:**
- Consumes: `ManifestRoute`, `loadManifest`
- Produces:
  - `resourceKey(resource: string): string`, `methodName(route: ManifestRoute): string`
  - `interface MethodModel { route: ManifestRoute; name: string; pathParams: ManifestParam[]; bodyParams: ManifestParam[]; queryParams: ManifestParam[]; rawBody: boolean; paged: boolean }`
  - `buildModel(manifest: Manifest): { key: string; resource: string; methods: MethodModel[] }[]`

Regeln:
- Bereich: erster Buchstabe klein (`SupplierOrders` wird `supplierOrders`). Ausnahme: `Login` wird `auth`.
- Methode: Präfix `index` wird `list`, `post` wird `create`, `put` wird `update`, `del` wird `delete`, jeweils allein oder vor einem Großbuchstaben. Sonst bleibt der PHP-Name.
- `pathParams` in der Reihenfolge der Platzhalter im Pfad.
- `rawBody` ist wahr, wenn der Body-Parameter `request_data` heißt: Er ist dann der ganze Body. Sonst bilden die benannten Parameter ein Objekt.
- `paged` ist wahr, wenn `pagination_data` existiert. Dieser Parameter fehlt in `queryParams`.

Ausnahmen (`Bereich.phpName`):

| PHP | SDK |
|---|---|
| `Login.index`, `Status.index` | `login`, `get` |
| `Documents.index`, `.getDocumentsListByElement`, `.post`, `.builddoc` | `download`, `list`, `upload`, `build` |
| `EmailTemplates.putbyLabel`, `.deleteByLAbel` | `updateByLabel`, `deleteByLabel` |
| `*.settodraft`, `*.settopaid`, `*.settounpaid`, `*.setinvoiced` | `setToDraft`, `setToPaid`, `setToUnpaid`, `setInvoiced` |
| `Setup.getListOfsocialNetworks` | `getListOfSocialNetworks` |
| `Thirdparties.splitdiscount` | `splitDiscount` |
| `Thirdparties.postSocieteAccount`, `.putSocieteAccount`, `.deleteSocieteAccount` | `createSocieteAccountForSite`, `updateSocieteAccountForSite`, `deleteSocieteAccountForSite` |
| `Webhook.listOfTriggers` | `listTriggers` |

- [ ] **Step 1: Fehlschlagende Tests schreiben:** Tabellentest für jede Regel und jede Ausnahme. Dazu über das echte Manifest:
  - 577 Methoden, kein doppelter Name je Bereich (ohne Groß-/Kleinschreibung), alle Namen passen zu `/^[a-z][A-Za-z0-9]*$/`.
  - Genau 37 Methoden mit `paged`.
  - Zusatznamen `iterate`, `listPage` und `<name>Page` kollidieren mit keiner Methode.
  - `supplierOrders.createContact` hat die `pathParams` `id, contactid, type, source`.
- [ ] **Step 2: `npm test`**: FAIL.
- [ ] **Step 3: Umsetzen.** Eine Ausnahme, die auf keine Route passt, lässt `buildModel` werfen.
- [ ] **Step 4: `npm test`**: PASS.
- [ ] **Step 5: Commit** `feat: Namens- und Signaturmodell`

---

### Task 7: Typabbildung

**Files:**
- Create: `tools/generate/types.ts`, `tests/unit/types.test.ts`

**Interfaces:**
- Consumes: `ManifestRoute`, `Manifest`
- Produces: `inputType(phpType: string): string`, `fieldType(phpType: string, entities: ReadonlySet<string>): string`, `returnType(route: ManifestRoute, entities: ReadonlySet<string>): string`, `ENTITY_BY_RESOURCE: Record<string, string>`

Regeln:
- `inputType`: `int`, `integer`, `float` wird `number`; `string` und Datumstypen `string`; `bool` `boolean`; `array` `Record<string, unknown> | unknown[]`; Vereinigungen vereinigt; sonst `unknown`.
- `fieldType`: Zahlen werden `number | string`, `bool` wird `boolean | number | string`, `string` bleibt `string`. Bekannte Entitäten und deren `X[]` bleiben erhalten, alles andere wird `unknown`. Es wird immer `| null` ergänzt, außer bei `unknown`.
- `returnType`, erste passende Regel:
  1. `index` mit Eintrag in `ENTITY_BY_RESOURCE`: `E[]`.
  2. `returns` nennt eine bekannte Entität `X` oder `X[]`: diese.
  3. `returns` beginnt mit `array{success:array{`: `SuccessResponse`.
  4. `returns` beginnt mit `array{filename:`: `DocumentContent`.
  5. Objektartige Rückgabe (`Obj`, `object`, `Object`, auch mit `|false` oder `|bool`) und Methode passt zu `^((get|put)([bB]y\w+)?|validate|close|reopen|approve|cancel|deny|refuse|settodraft|setToDraft|settopaid|settounpaid|setinvoiced)$`: `E`.
  6. `int`: `number`, `float`: `number | string`, `string`: `string`.
  7. Sonst `unknown`.

`ENTITY_BY_RESOURCE`:

| Bereich | Entität | Bereich | Entität | Bereich | Entität |
|---|---|---|---|---|---|
| AgendaEvents | ActionComm | Interventions | Fichinter | Receptions | Reception |
| BankAccounts | Account | Invoices | Facture | Salaries | Salary |
| Boms | BOM | KnowledgeManagement | KnowledgeRecord | Shipments | Expedition |
| Categories | Categorie | Mailings | Mailing | StockMovements | MouvementStock |
| Contacts | Contact | Members | Adherent | Subscriptions | Subscription |
| Contracts | Contrat | MembersTypes | AdherentType | SupplierInvoices | FactureFournisseur |
| Donations | Don | Mos | Mo | SupplierOrders | CommandeFournisseur |
| EmailTemplates | CEmailTemplate | MultiCurrencies | MultiCurrency | SupplierProposals | SupplierProposal |
| EventAttendees | ConferenceOrBoothAttendee | ObjectLinks | ObjectLink | Tasks | Task |
| ExpenseReports | ExpenseReport | Orders | Commande | Thirdparties | Societe |
| Holidays | Holiday | Paiements | Paiement | Tickets | Ticket |
| Partnerships | Partnership | Productlots | Productlot | Users | User |
| Products | Product | Projects | Project | Warehouses | Entrepot |
| Proposals | Propal | Webhook | Target | Workstations | Workstation |
| Zapier | Hook | | | | |

Ausnahmen je Methode: `Recruitments.*JobPosition` wird `RecruitmentJobPosition`, `Recruitments.*Candidature` wird `RecruitmentCandidature` (nur get, put, index), `Invoices.getTemplateInvoice` und `.indexTemplateInvoices` werden `FactureRec` bzw. `FactureRec[]`, `Users.getInfo` wird `User`.

- [ ] **Step 1: Fehlschlagende Tests schreiben:** Tabellentest je Regel. Dazu am Manifest: `Invoices.get` ergibt `Facture`, `Invoices.index` `Facture[]`, `Invoices.post` `number`, `Orders.getLine` `unknown`, `Thirdparties.delete` `SuccessResponse`, `Documents.index` `DocumentContent`, `Recruitments.indexCandidature` `RecruitmentCandidature[]`.
- [ ] **Step 2: `npm test`**: FAIL.
- [ ] **Step 3: Umsetzen.** Weicht ein Manifest-Wert von einer Erwartung ab, `returns` der Route ansehen und die Regel korrigieren, nicht den Test aufweichen.
- [ ] **Step 4: `npm test`**: PASS.
- [ ] **Step 5: Commit** `feat: Typabbildung`

---

### Task 8: Generator und Client

**Files:**
- Create: `tools/generate/emit.ts`, `tools/generate/cli.ts`, `src/types.ts`, `src/client.ts`, `src/generated/**` (erzeugt), `tests/unit/client.test.ts`, `tests/unit/generated.test.ts`
- Modify: `src/index.ts`

**Interfaces:**
- Consumes: `buildModel`, `inputType`, `fieldType`, `returnType`, `HttpClient`, `buildPath`, `paginate`
- Produces:
  - `emitAll(manifest: Manifest): Map<string, string>`, Schlüssel sind Pfade relativ zu `src/generated`
  - `src/types.ts`: `EntityInput<T> = Partial<T> & Record<string, unknown>`, `SuccessResponse { success: { code: number; message?: string; [key: string]: unknown } }` (z. B. liefert `/status` hier `dolibarr_version`), `DocumentContent { filename: string; 'content-type': string; filesize: number | false; content: string; encoding: string; langcode?: string; template?: string | null }`
  - `class Dolibarr { constructor(config: DolibarrConfig); request<T = unknown>(method: HttpMethod, path: string, init?: RequestOptions & { query?: object; body?: unknown }): Promise<T> }` mit einer schreibgeschützten Eigenschaft je Bereich

Form des erzeugten Codes:

```ts
export class InvoicesResource {
  readonly #http: HttpClient;
  constructor(http: HttpClient) { this.#http = http; }

  /** GET /invoices/{id} */
  get(id: string | number, query?: InvoicesGetQuery, options?: RequestOptions): Promise<Facture> {
    return this.#http.request({ method: 'GET', path: buildPath('/invoices/{id}', { id }), query }, options);
  }
}
```

- `body` und `query` sind Pflicht, wenn einer ihrer Parameter Pflicht ist, sonst optional. Vor einem Pflichtparameter steht kein optionaler: Dann wird der frühere als `| undefined` geschrieben.
- Bei `rawBody` hat `body` den Typ `EntityInput<E>` bei `post`, `put`, `putBy*`, sonst `Record<string, unknown>`.
- Rückgabetyp `unknown` wird zu `<T = unknown>(...): Promise<T>`.
- `paged`-Methoden bekommen zusätzlich `<name>Page` mit `pagination_data: true` und Rückgabe `Page<E>`.
- Jeder Bereich mit `list`, `limit` und `page` bekommt `iterate(query?, options?)` über `paginate`. Es nutzt `listPage`, wenn vorhanden.
- Entitäten sind Interfaces mit optionalen Feldern und `[key: string]: unknown`. Weggelassen werden Felder vom Typ `DoliDB` sowie `error`, `errors`, `warnings`.
- `auth.loginUnsecured` bekommt `@deprecated`, weil das Passwort in der URL steht.
- `cli.ts` leert `src/generated` und schreibt neu. Mit `--check` schreibt es nichts und endet bei Abweichung mit Code 1.

- [ ] **Step 1: Fehlschlagende Tests schreiben**

```ts
await dolibarr.invoices.get(42);                       // GET /invoices/42
await dolibarr.thirdparties.create({ name: 'ACME' });  // POST /thirdparties, Body {"name":"ACME"}
await dolibarr.products.listPage({ limit: 5 });        // GET /products?limit=5&pagination_data=1
await dolibarr.request('GET', '/meinmodul/dinge', { query: { limit: 5 } });
```

Je Aufruf Verb, URL und Body prüfen. Dazu: `products.iterate` läuft über zwei Seiten. `request` lehnt einen Pfad ohne führenden `/` mit `TypeError` ab. `expectTypeOf(dolibarr.invoices.get).returns.resolves.toEqualTypeOf<Facture>()`. `generated.test.ts`: `emitAll(loadManifest())` stimmt mit den Dateien in `src/generated` überein.

- [ ] **Step 2: `npm test`**: FAIL.
- [ ] **Step 3: Umsetzen**, dann `npm run generate`.
- [ ] **Step 4: `npm test && npm run typecheck && npm run build`**: PASS.
- [ ] **Step 5: Commit** `feat: Generator und Client mit allen Bereichen`

---

### Task 9: Vollständigkeitstest

**Files:**
- Create: `tests/unit/coverage.test.ts`

**Interfaces:**
- Consumes: `loadManifest`, `buildModel`, `Dolibarr`, `fakeFetch`

- [ ] **Step 1: Test schreiben.** `it.each` über alle 577 Methoden aus `buildModel`. Pfadwerte `p1`, `p2`, …, Body `{ b: 1 }`, Query `{ q: 1 }`, jeweils nur, wenn die Route sie hat. Die Erwartung stammt aus der Manifest-Route, nicht aus erzeugtem Code:

```ts
expect(init.method).toBe(route.verb);
expect(url.pathname).toBe('/api/index.php' + route.path.replace(/\{\w+\}/g, () => `p${++n}`));
expect(url.search).toBe(hasQuery ? '?q=1' : '');
expect(init.body).toBe(hasBody ? '{"b":1}' : undefined);
```

Dazu: Die Zahl der geprüften Methoden ist 577, und keine Bereichsklasse hat Methoden außerhalb von Modell, `iterate` und `*Page`.

- [ ] **Step 2: `npm test`**: PASS. Zur Gegenprobe ein Verb in einer erzeugten Datei ändern, FAIL sehen, dann `npm run generate`.
- [ ] **Step 3: Commit** `test: alle 577 Endpunkte abgedeckt`

---

### Task 10: Live-Tests

**Files:**
- Create: `tests/live/routes.test.ts`, `tests/live/read.test.ts`, `tests/live/lifecycle.test.ts`, `tests/live/env.ts`

**Interfaces:**
- Consumes: `Dolibarr`, `DolibarrApiError`, `loadManifest`

- [ ] **Step 1: `routes.test.ts`.** Alle 575 Routen mit `public: false`, Platzhalter `0`, ohne Body, fester Key `invalid-key`, höchstens 8 gleichzeitig. Erwartet: überall 401. Die Anmeldung scheitert vor dem Aufruf, es ändert sich nichts. Braucht nur `DOLIBARR_URL`.
- [ ] **Step 2: `read.test.ts`.** Mit `DOLIBARR_API_KEY`: `status.get()` meldet Version `23.0.3`. Für jeden Bereich mit `list` ohne Pflicht-Query ein Aufruf mit `limit: 1`: Ergebnis ist ein Array, oder der Fehler ist ein `DolibarrApiError` mit 401, 403, 404 oder 501 (Modul oder Recht fehlt). Diese Bereiche gibt der Test aus. Ohne Key wird übersprungen.
- [ ] **Step 3: `lifecycle.test.ts`.** Nur mit `DOLIBARR_TEST_ALLOW_WRITES=1`. Namen beginnen mit `sdk-test-<uuid>`:
  1. Kunde anlegen, lesen, umbenennen, erneut lesen.
  2. Kontakt und Produkt anlegen, Produkt über `getByRef` finden.
  3. Rechnungsentwurf mit einer Zeile anlegen, Zeile ändern und löschen. Nicht freigeben, weil sich freigegebene Rechnungen nicht sicher löschen lassen.
  4. `iterate` mit `limit: 1` über zwei Testprodukte.
  5. Gelöschter Kunde ergibt `DolibarrApiError` 404.

  Jede angelegte ID kommt auf einen Stapel, `afterAll` löscht rückwärts und nur diese IDs. Ein fehlgeschlagenes Löschen lässt den Lauf scheitern und nennt die ID.
- [ ] **Step 4: Ausführen**

```bash
DOLIBARR_URL=http://localhost:3000 npm run test:live
```

Ohne Key: Routentest PASS, Rest übersprungen. Mit Key und Schreibfreigabe: alles PASS. Passt ein Typ nicht zur echten Antwort, zuerst einen Unit-Test in Task 7 ergänzen, dann die Regel korrigieren.
- [ ] **Step 5: Commit** `test: Live-Tests gegen Dolibarr`

---

### Task 11: Paket, Doku, CI

**Files:**
- Modify: `package.json`, `README.md`, `.github/workflows/node.js.yml`
- Create: `tests/package/smoke.sh`

- [ ] **Step 1: `smoke.sh` schreiben.** Es packt mit `npm pack`, installiert das Archiv in einem frischen temporären Ordner und prüft `import { Dolibarr }`, `require()` und die Typprüfung einer kleinen `.ts`-Datei. Skript `test:package`.
- [ ] **Step 2: Ausführen**: FAIL, `exports` fehlt.
- [ ] **Step 3: `package.json` ergänzen:** `exports` mit `types` und `default`, `files: ["dist"]`, `sideEffects: false`, Version `0.1.0`. `publishConfig` und Lizenz bleiben unverändert.
- [ ] **Step 4: `npm run build && npm run test:package`**: PASS.
- [ ] **Step 5: README schreiben:** Installation, Schnellstart, API-Key in Dolibarr anlegen, Aufbau der Methoden, Pagination, Fehler, Dokument hoch- und herunterladen (Base64 mit `Buffer`), eigene Module über `request`, Warnung vor ändernden GET-Endpunkten, neue Dolibarr-Version übernehmen, Live-Tests.
- [ ] **Step 6: CI auf Node 22 und 24 umstellen:** `npm ci`, `typecheck`, `test`, `npm run generate -- --check`, `build`, `test:package`. Keine Live-Tests.
- [ ] **Step 7: Alle CI-Befehle lokal ausführen**: PASS.
- [ ] **Step 8: Commit** `docs: README, Paket und CI`
