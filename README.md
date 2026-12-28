# Dolibarr SDK für Node.js

Typisiertes SDK für die komplette REST-API von [Dolibarr](https://www.dolibarr.org) 23: alle 577 Endpunkte in 49 Bereichen, ohne Laufzeit-Abhängigkeiten.

Benötigt Node.js 24 oder neuer.

## Schnellstart

Das Paket ist für GitHub Packages vorgesehen. Dafür braucht das Projekt eine `.npmrc` mit `@felix-binder:registry=https://npm.pkg.github.com` und ein GitHub-Token.

```bash
npm install @felix-binder/dolibarr-sdk
```

```ts
import { Dolibarr } from '@felix-binder/dolibarr-sdk';

const dolibarr = new Dolibarr({
  url: 'https://erp.example.com',
  apiKey: process.env.DOLIBARR_API_KEY,
});

const customerId = await dolibarr.thirdparties.create({ name: 'ACME GmbH', client: 1, code_client: 'auto' });

const invoiceId = await dolibarr.invoices.create({ socid: customerId, type: 0, date: Math.floor(Date.now() / 1000) });
await dolibarr.invoices.createLine(invoiceId, { desc: 'Beratung', qty: 2, subprice: 120, tva_tx: 20 });
const invoice = await dolibarr.invoices.get(invoiceId);
```

**API-Key:** In Dolibarr das Modul „API/Webservices (REST)“ aktivieren und den Key in der Benutzerkarte erzeugen. Der Key hat die Rechte dieses Benutzers.

## Konfiguration

| Option | Bedeutung |
|---|---|
| `url` | Adresse der Installation, mit oder ohne `/api/index.php` |
| `apiKey` | API-Key, wird nur als Header gesendet |
| `entity` | Mandant bei Multi-Company |
| `timeoutMs` | Zeitlimit je Anfrage, Standard 30000 |
| `headers` | zusätzliche Header |
| `fetch` | eigenes `fetch`, z. B. für Proxys oder Tests |

## Aufbau der Methoden

Jeder Bereich der API ist eine Eigenschaft, z. B. `dolibarr.invoices` oder `dolibarr.supplierOrders`. Überall gleich sind `list`, `get`, `create`, `update` und `delete`, soweit Dolibarr sie anbietet. Der Editor zeigt zu jeder Methode den Endpunkt.

Die Argumente sind immer: Werte aus dem Pfad, dann Body oder Query, dann Optionen (`signal`, `timeoutMs`, `headers`).

```ts
await dolibarr.invoices.list({ limit: 20, sortfield: 't.datef', sortorder: 'DESC' });
await dolibarr.products.list({ sqlfilters: "(t.ref:like:'SERVICE-%')" });
await dolibarr.thirdparties.get(42, { signal: controller.signal });
```

Die Typen heißen wie in Dolibarr, z. B. `Facture` für Rechnungen und `Societe` für Geschäftspartner. Alle Felder sind optional, und Zahlen sind `number | string`, weil Dolibarr beides liefert. Wo Dolibarr keinen Typ nennt, ist das Ergebnis `unknown` und lässt sich setzen: `dolibarr.setup.getListOfCurrencies<Currency[]>()`.

## Listen durchlaufen

```ts
for await (const product of dolibarr.products.iterate({ limit: 100 })) {
  console.log(product.ref);
}

const { data, pagination } = await dolibarr.products.listPage({ limit: 50, page: 0 });
```

Seiten zählen ab 0. `listPage` gibt es, wo Dolibarr Gesamtzahlen liefert. Für andere Methoden mit `limit` und `page` gibt es `paginate`:

```ts
import { paginate } from '@felix-binder/dolibarr-sdk';

const towns = paginate((query) => dolibarr.setup.getListOfTowns<Town[]>(query), { limit: 500 });
```

## Fehler

```ts
import { DolibarrApiError, DolibarrConnectionError } from '@felix-binder/dolibarr-sdk';

try {
  await dolibarr.orders.get(1);
} catch (error) {
  if (error instanceof DolibarrApiError) console.error(error.status, error.message, error.body);
  if (error instanceof DolibarrConnectionError) console.error(error.timeout, error.cause);
}
```

Das SDK wiederholt keine Anfragen. Bei Dolibarr ändern auch einzelne GET-Endpunkte Daten: `users.setPassword`, `users.setGroup`, `mailings.clone`, `accountancy.exportData` und `thirdparties.generateBankAccountDocument`.

Weiterleitungen führen zu einem Fehler, damit der API-Key nie an einen anderen Server geht. Trag in `url` die endgültige Adresse ein, also `https://…`.

`thirdparties.list`, `webhook.list` und `documents.list` antworten mit 404, wenn nichts passt. `iterate` liefert dann einfach nichts.

Werte im Pfad dürfen keinen `/` enthalten, und Dolibarr sperrt dort auch Zeichen wie `: ; ? # %` und Klammern, also auch vorläufige Referenzen wie `(PROV12)`. Such solche Referenzen mit `list` und `sqlfilters`.

### Bekannte Fehler in Dolibarr 23.0.3

Diese Endpunkte scheitern in Dolibarr selbst, das SDK kann sie nicht reparieren:

| Methode | Verhalten |
| --- | --- |
| `paiements.update`, `supplierProposals.update` | immer 500 |
| `tasks.addTimeSpent` | immer 500, Zeiten lassen sich über die API nicht erfassen |
| `warehouses.update`, `warehouses.delete` | immer 403 |
| `thirdparties.getSalesRepresentatives` | immer 404 |
| `projects.getByRefExt`, `proposals.getByRefExt` | finden nie etwas |
| `users.…UserNotification` | Benachrichtigungen landen nicht beim Benutzer |
| `expenseReports.updatePayment` | speichert, antwortet dann aber mit 404 oder einer fremden Spesenabrechnung |
| `objectLinks.deleteByValues` | nur mit `notrigger: 1` |
| `mos.produceAndConsumeAll` | 500 bei Aufträgen mit Komponenten; `mos.produceAndConsume` funktioniert |

## Dokumente

```ts
await dolibarr.documents.upload({
  filename: 'angebot.pdf',
  modulepart: 'proposal',
  ref: 'PR2601-0001',
  filecontent: (await readFile('angebot.pdf')).toString('base64'),
  fileencoding: 'base64',
});

const file = await dolibarr.documents.download({ modulepart: 'facture', original_file: 'FA2601-0001/FA2601-0001.pdf' });
await writeFile(file.filename, Buffer.from(file.content, 'base64'));
```

## Eigene Module

```ts
const things = await dolibarr.request<Thing[]>('GET', '/mymodule/things', { query: { limit: 5 } });
```

## Entwicklung

```bash
npm install
npm test                 # ohne Server
npm run typecheck
npm run test:live        # gegen eine Testinstanz
```

Die Live-Tests lesen `.env.test.local` (wird nicht eingecheckt):

```
DOLIBARR_URL=http://localhost:3000
DOLIBARR_API_KEY=...
DOLIBARR_TEST_ALLOW_WRITES=1
```

Nur mit der letzten Zeile schreiben sie. `tests/live/full.test.ts` ruft dann jeden Endpunkt auf. Welche dabei scheitern dürfen und warum, steht in `tests/live/full/known.ts`.

Die Tests löschen ihre Datensätze (`sdk…`) wieder. Pro Lauf bleiben ein Lager, ein Gehalt, Lagerbewegungen und automatische Agenda-Einträge zurück, weil die API sie nicht löscht. Nie gegen eine produktive Instanz ausführen.

### Neue Dolibarr-Version

`src/generated` entsteht aus der Endpunktliste in `spec/`. Für eine neue Version:

1. Liste aus einem laufenden Container holen (liest nur): `docker exec -i <container> php < tools/extract-routes.php > spec/dolibarr-<version>.json`
2. Dateinamen in `tools/generate/manifest.ts` und Zahlen in den Tests anpassen.
3. `npm run generate` und alle Tests ausführen.
