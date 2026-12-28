# Dolibarr SDK für Python

Typisiertes SDK für die komplette REST-API von [Dolibarr](https://www.dolibarr.org) 23: alle 577 Endpunkte in 49 Bereichen, synchron und mit asyncio.

Benötigt Python 3.11 oder neuer. Einzige Abhängigkeit ist [httpx](https://www.python-httpx.org).

## Schnellstart

Das Paket ist noch nicht auf PyPI. Bis dahin lässt es sich aus dem Repo installieren:

```bash
pip install "dolibarr-sdk @ git+https://github.com/Felix-Binder/dolibarr-sdk.git#subdirectory=packages/python"
```

```python
import os
import time

from dolibarr_sdk import Dolibarr

with Dolibarr("https://erp.example.com", os.environ["DOLIBARR_API_KEY"]) as dolibarr:
    customer_id = dolibarr.thirdparties.create({"name": "ACME GmbH", "client": 1, "code_client": "auto"})
    invoice_id = dolibarr.invoices.create({"socid": customer_id, "type": 0, "date": int(time.time())})
    dolibarr.invoices.create_line(invoice_id, {"desc": "Beratung", "qty": 2, "subprice": 120, "tva_tx": 20})
    invoice = dolibarr.invoices.get(invoice_id)
    print(invoice.get("ref"))
```

Mit asyncio heißen alle Methoden gleich:

```python
from dolibarr_sdk import AsyncDolibarr

async with AsyncDolibarr("https://erp.example.com", api_key) as dolibarr:
    invoice = await dolibarr.invoices.get(1)
    async for product in dolibarr.products.iterate():
        print(product.get("ref"))
```

**API-Key:** In Dolibarr das Modul „API/Webservices (REST)“ aktivieren und den Key in der Benutzerkarte erzeugen. Der Key hat die Rechte dieses Benutzers.

## Konfiguration

| Option | Bedeutung |
| --- | --- |
| `url` | Adresse der Installation, mit oder ohne `/api/index.php` |
| `api_key` | API-Key, wird nur als Header gesendet |
| `entity` | Mandant bei Multi-Company |
| `timeout` | längste Wartezeit in Sekunden auf die Verbindung und auf jeden Teil der Antwort, Standard 30 |
| `headers` | zusätzliche Header |
| `http_client` | eigener `httpx.Client` oder `httpx.AsyncClient`, z. B. für Proxys oder Tests |

## Aufbau der Methoden

Jeder Bereich der API ist ein Attribut, z. B. `dolibarr.invoices` oder `dolibarr.supplier_orders`. Überall gleich sind `list`, `get`, `create`, `update` und `delete`, soweit Dolibarr sie anbietet.

Zuerst kommen die Werte aus dem Pfad, dann bei freiem Inhalt ein Dictionary. Alles andere sind benannte Parameter, die wie in Dolibarr heißen. Jede Methode nimmt außerdem `headers` und `timeout`.

```python
dolibarr.invoices.list(limit=20, sortfield="t.datef", sortorder="DESC")
dolibarr.products.list(sqlfilters="(t.ref:like:'SERVICE-%')")
dolibarr.thirdparties.update(42, {"email": "office@example.com"}, timeout=5)
```

Datensätze sind normale Dictionaries. Ihre Typen stehen in `dolibarr_sdk.types` und heißen wie in Dolibarr, z. B. `Facture` für Rechnungen und `Societe` für Geschäftspartner. Lies Felder mit `.get()`, weil Dolibarr nicht immer alle liefert. Zahlen kommen teils als Text, die Typen zeigen das.

## Listen durchlaufen

```python
for product in dolibarr.products.iterate(limit=100):
    print(product.get("ref"))

page = dolibarr.products.list_page(limit=50, page=0)
print(page["pagination"]["total"], page["data"])
```

Seiten zählen ab 0. `list_page` gibt es, wo Dolibarr Gesamtzahlen liefert. Für andere Methoden mit `limit` und `page` gibt es `paginate` und `paginate_async`:

```python
from dolibarr_sdk import paginate

for town in paginate(dolibarr.setup.get_list_of_towns, limit=500):
    print(town)
```

## Fehler

```python
from dolibarr_sdk import DolibarrApiError, DolibarrConnectionError

try:
    dolibarr.orders.get(1)
except DolibarrApiError as error:
    print(error.status, error, error.body)
except DolibarrConnectionError as error:
    print(error.timeout, error.__cause__)
```

Ungültige Argumente, z. B. eine leere ID, führen zu `ValueError`, bevor etwas gesendet wird.

Das SDK wiederholt keine Anfragen und folgt keinen Weiterleitungen, damit der API-Key nie an einen anderen Server geht. Trag in `url` die endgültige Adresse ein, also `https://…`.

Eigenheiten und bekannte Fehler von Dolibarr gelten für beide SDKs. Sie stehen beim [Node-SDK](../node/README.md#fehler).

## Dokumente

```python
import base64
from pathlib import Path

dolibarr.documents.upload(
    filename="angebot.pdf",
    modulepart="proposal",
    ref="PR2601-0001",
    filecontent=base64.b64encode(Path("angebot.pdf").read_bytes()).decode(),
    fileencoding="base64",
)

file = dolibarr.documents.download(modulepart="facture", original_file="FA2601-0001/FA2601-0001.pdf")
Path(file["filename"]).write_bytes(base64.b64decode(file["content"]))
```

## Eigene Module

```python
things = dolibarr.request("GET", "/mymodule/things", query={"limit": 5})
```

## Lizenz

[MIT](LICENSE)
