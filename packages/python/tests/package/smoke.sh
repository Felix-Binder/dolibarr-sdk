#!/usr/bin/env bash
# Builds the wheel, installs it in an empty environment and uses it there. PYTHON needs the module build.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

"${PYTHON:-python}" -m build --outdir "$tmp/dist" "$root" >/dev/null
"${PYTHON:-python}" -m venv "$tmp/venv"
"$tmp/venv/bin/pip" install --quiet --disable-pip-version-check mypy "$tmp"/dist/*.whl
cd "$tmp"
cat >use.py <<'PY'
from dolibarr_sdk import Dolibarr
from dolibarr_sdk.types import Facture

with Dolibarr("http://localhost") as dolibarr:
    print(dolibarr.invoices.list_page.__name__)


def load(d: Dolibarr) -> list[Facture]:
    return d.invoices.list(limit=1)


wrong: int = Dolibarr("http://localhost").invoices.get(1)  # type: ignore[assignment]
PY
sed '/^wrong/d' use.py >run.py
test "$("$tmp/venv/bin/python" run.py)" = list_page
# Fails if the types of the package are not found: then the ignored error does not exist.
"$tmp/venv/bin/mypy" --strict --no-error-summary use.py
echo "package ok: $(du -k dist/*.whl | cut -f1) KB"
