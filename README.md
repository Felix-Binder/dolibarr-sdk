# Dolibarr SDKs

Typisierte SDKs für die komplette REST-API von [Dolibarr](https://www.dolibarr.org) 23.

| Paket | Ordner | Stand |
| --- | --- | --- |
| Node.js | [packages/node](packages/node) | alle 577 Endpunkte |
| Python | [packages/python](packages/python) | alle 577 Endpunkte, synchron und asyncio |

## Aufbau

- `spec/`: Endpunktliste, aus Dolibarr ausgelesen, Grundlage für alle SDKs
- `tools/`: Generator, der daraus den Code der SDKs schreibt
- `packages/`: die SDKs, jedes mit eigener Version und eigenem Changelog

## Entwicklung

```bash
npm install
npm test                 # ohne Server
npm run typecheck
npm run generate         # schreibt den generierten Code beider SDKs neu
npm run test:live        # gegen eine Testinstanz
```

Das Python-SDK, in `packages/python` und mit aktivem venv:

```bash
pip install -e . --group dev
pytest                   # ohne Server
mypy
```

Die Live-Tests lesen `.env.test.local` im Hauptordner (wird nicht eingecheckt):

```
DOLIBARR_URL=http://localhost:3000
DOLIBARR_API_KEY=...
DOLIBARR_TEST_ALLOW_WRITES=1
```

Für Python laufen sie im Hauptordner. `PYTHON` zeigt auf ein Python mit installiertem `httpx`:

```bash
PYTHON=packages/python/.venv/bin/python node --env-file=.env.test.local --test packages/python/tests/live/full.test.ts
```

Nur mit der letzten Zeile der Datei schreiben sie. `full.test.ts` ruft dann jeden Endpunkt auf. Welche dabei scheitern dürfen und warum, steht in [known.ts](packages/node/tests/live/full/known.ts).

Die Tests löschen ihre Datensätze (`sdk…`) wieder. Pro Lauf bleiben ein Lager, ein Gehalt, Lagerbewegungen und automatische Agenda-Einträge zurück, weil die API sie nicht löscht. Nie gegen eine produktive Instanz ausführen.

## Versionen

[release-please](https://github.com/googleapis/release-please) liest die Commits auf `main` und hält je Paket einen Pull Request mit neuer Version und Changelog aktuell. Wird er gemergt, entstehen Tag (`node-v0.1.0`, `python-v0.1.0`) und GitHub-Release. Auf npm und PyPI wird noch nichts veröffentlicht.

| Commit | Wirkung vor 1.0.0 |
| --- | --- |
| `fix: …` | 0.1.0 → 0.1.1 |
| `feat: …` | 0.1.0 → 0.2.0 |
| `feat!: …` oder `BREAKING CHANGE:` | 0.1.0 → 0.2.0 |
| `docs:`, `test:`, `build:`, `chore:` … | keine neue Version |

Ein Commit zählt für ein Paket, wenn er Dateien in dessen Ordner ändert.

## Neue Dolibarr-Version

1. Liste aus einem laufenden Container holen (liest nur): `docker exec -i <container> php < tools/extract-routes.php > spec/dolibarr-<version>.json`
2. Dateinamen in `tools/generate/manifest.ts` und Zahlen in den Tests anpassen.
3. `npm run generate` und alle Tests ausführen.

## Lizenz

[MIT](LICENSE)
