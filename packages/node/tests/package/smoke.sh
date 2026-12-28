#!/usr/bin/env bash
# Packs the SDK, installs it in an empty project and uses it from ESM, CommonJS and TypeScript.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

rm -rf "$root/dist" # packing has to build
npm pack "$root" --silent --pack-destination "$tmp" >/dev/null
cd "$tmp"
echo '{"private":true}' >package.json
npm install --silent --no-audit --no-fund ./*.tgz

use="new Dolibarr({ url: 'http://localhost' }).invoices.listPage.name === 'listPage' || process.exit(1)"
node --input-type=module -e "import { Dolibarr } from '@felix-binder/dolibarr-sdk'; $use"
node --input-type=commonjs -e "const { Dolibarr } = require('@felix-binder/dolibarr-sdk'); $use"

cat >index.ts <<'TS'
import { Dolibarr, DolibarrApiError, type Facture, type InvoicesListQuery } from '@felix-binder/dolibarr-sdk';
const query: InvoicesListQuery = { limit: 1 };
export const load = (d: Dolibarr): Promise<Facture[]> => d.invoices.list(query);
export const isMissing = (e: unknown): boolean => e instanceof DolibarrApiError && e.status === 404;
// @ts-expect-error the declarations must be resolved, not fall back to any
export const wrong: Promise<number> = load(new Dolibarr({ url: 'http://localhost' }));
TS
"$root/../../node_modules/.bin/tsc" --noEmit --strict --target es2024 --module nodenext --types "" index.ts
echo "package ok: $(du -k ./*.tgz | cut -f1) KB"
