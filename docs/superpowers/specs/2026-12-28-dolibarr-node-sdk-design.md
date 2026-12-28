# Dolibarr Node SDK: Entwurf

## Ziel und Grund

Ein Node-SDK, mit dem ein Node-Projekt **alle** REST-Endpunkte von Dolibarr bedienen kann, typisiert und testgetrieben entwickelt. Der bisherige Code in `dolibarrSDK` und `temp-dolibarr-sdk` ist nur Ideengeber und wird ersetzt.

## Ausgangslage (geprüft an der Instanz `localhost:3000`, Dolibarr 23.0.3)

- 577 eindeutige Endpunkte in 49 Bereichen: 260 GET, 150 POST, 80 PUT, 87 DELETE. Ermittelt über Restlers eigenen Router im Container.
- Alle 259 geschützten GET-Pfade der Liste existieren live: Ein ungültiger Key ergibt dort 401, ein unbekannter Pfad 404.
- `swagger.json` reicht als Quelle nicht: Es zeigt nur Endpunkte, die für den Key und die aktiven Module sichtbar sind, und beschreibt Antworten ungenau.
- 37 Endpunkte unterstützen `pagination_data` und antworten dann mit `{ data, pagination }`. Seiten zählen ab 0.
- Fehler kommen in zwei Formen: JSON `{ error: { code, message }, debug }` oder reiner Text/HTML (z. B. 501 `API not found`).
- Einige GET-Endpunkte **ändern Daten** (`/users/{id}/setPassword`, `/users/{id}/setGroup/{group}`).

## Ansätze

| Ansatz | Vorteil | Nachteil |
|---|---|---|
| A: 577 Methoden von Hand | volle Kontrolle | fehleranfällig, veraltet mit jeder Dolibarr-Version |
| B: Standard-Generator auf `swagger.json` | wenig eigener Code | unvollständig, schlechte Typen und Methodennamen |
| **C: handgeschriebener Kern, generierte Bereiche** | vollständig, gegen die Liste prüfbar, bei neuer Version neu erzeugbar | eigener kleiner Generator |

**Gewählt: C.** Nur so lässt sich „alle Endpunkte“ beweisen, denn ein Test vergleicht SDK und Liste eins zu eins.

## Öffentliche API

```ts
import { Dolibarr, paginate, DolibarrApiError } from '@felix-binder/dolibarr-sdk';

const dolibarr = new Dolibarr({ url: 'http://localhost:3000', apiKey });

await dolibarr.invoices.get(42);
await dolibarr.invoices.getLines(42);
await dolibarr.thirdparties.create({ name: 'ACME', client: 1 });
await dolibarr.products.listPage({ limit: 50, page: 0 });          // { data, pagination }
for await (const p of dolibarr.products.iterate({ limit: 100 })) {}
await dolibarr.request('GET', '/meinmodul/dinge', { query: { limit: 5 } });
```

- **Konfiguration:** `url` (mit oder ohne `/api/index.php`), `apiKey?`, `entity?` (Multi-Company), `timeoutMs?` (Standard 30000), `headers?`, `fetch?`.
- **Methoden:** Pfadparameter der Reihe nach, dann `body`, dann `query`, dann `options` (`signal`, `timeoutMs`, `headers`).
- **Rückgabe:** direkt die Daten, keine Hülle. Wo Dolibarr keinen brauchbaren Typ nennt: `unknown`, per Typparameter setzbar.
- **Entitätstypen:** alle Felder optional und `null`-fähig, Zahlen als `number | string`, weil Dolibarr beides liefert. Zusatzfelder bleiben zugänglich.
- **Fehler:** `DolibarrError` als Basis, `DolibarrApiError` (Status, Meldung, Methode, Pfad), `DolibarrConnectionError` (Netzwerk, Timeout).

## Regeln

- API-Key nur im Header `DOLAPIKEY`, nie in URL, Fehlermeldung oder Log-Ausgabe.
- Keine automatischen Wiederholungen, weil auch GET Daten ändern kann.
- Keine Laufzeit-Abhängigkeiten, eingebautes `fetch`.
- Entwicklung mit Node 26 LTS, unterstützt ab Node 24, reines ESM. `require()` funktioniert trotzdem.
- Entwicklungs-Abhängigkeiten nur `typescript` und `@types/node`; Tests laufen mit `node:test`.
- Weiterleitungen werden nicht verfolgt, damit der API-Key den Server nie verlässt.
- Generierter Code wird eingecheckt. Nutzer brauchen weder PHP noch den Generator.
- Aus dem Dolibarr-Quellcode (GPL) werden nur Namen, Pfade und Typen übernommen, keine Beschreibungstexte.

## Tests

1. **Unit-Tests** mit eingespeistem `fetch`, ohne Server.
2. **Vollständigkeitstest:** Für jeden der 577 Endpunkte wird die SDK-Methode aufgerufen und Verb, Pfad, Query und Body werden geprüft.
3. **Routentest live:** Alle 575 geschützten Endpunkte mit ungültigem Key, erwartet 401. Verändert nichts.
4. **Integrationstest live** mit API-Key: Anlegen, Lesen, Ändern, Löschen. Schreibt nur mit `DOLIBARR_TEST_ALLOW_WRITES=1` und räumt auf.

## Nicht enthalten

Browser-Unterstützung, Hilfen zum Bauen von `sqlfilters`, Webhook-Empfang, andere Dolibarr-Versionen als 23, Veröffentlichung auf npm.

## Offen für den Umsetzenden

Interne Aufteilung des Generators, Formatierung und Wortlaut der README.
