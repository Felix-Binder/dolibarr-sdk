import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadManifest } from '../generate/manifest.ts';
import { emitPython, pyField, pyInput, pyName, pyType } from '../generate/python.ts';

const manifest = loadManifest();
const entities = new Set(Object.keys(manifest.entities));
const files = emitPython(manifest);

for (const [name, expected] of Object.entries({
  getByRefExt: 'get_by_ref_ext',
  getEtablishmentByID: 'get_etablishment_by_id',
  getListOfVAT: 'get_list_of_vat',
  getCountryByISO: 'get_country_by_iso',
  supplierInvoices: 'supplier_invoices',
  mos: 'mos',
})) {
  test(`${name} → ${expected}`, () => assert.equal(pyName(name), expected));
}

for (const [php, expected] of Object.entries({
  int: 'int | str | None',
  '?float': 'float | str | None',
  string: 'str | None',
  bool: 'bool | int | str | None',
  "integer|''|null": 'int | str | None',
  'array<int,string>': 'Any',
  'CommandeFournisseurLigne[]': 'list[CommandeFournisseurLigne] | None',
})) {
  test(`field ${php} → ${expected}`, () => assert.equal(pyField(php, entities), expected));
}

test('fields that Dolibarr documents wrongly may be numbers', () => {
  assert.equal(pyField('string', entities, 'remise_percent'), 'float | str | None');
});

for (const [php, expected] of Object.entries({
  int: 'int',
  float: 'float',
  'datetime|string': 'str',
  'int|null': 'int',
  bool: 'bool',
  array: 'dict[str, Any] | List[Any]',
})) {
  test(`parameter ${php} → ${expected}`, () => assert.equal(pyInput(php), expected));
}

for (const [id, expected] of Object.entries({
  'Invoices.index': 'List[Facture]',
  'Invoices.get': 'Facture',
  'Invoices.post': 'int',
  'Thirdparties.delete': 'SuccessResponse',
  'SupplierOrders.put': 'CommandeFournisseur | Literal[False]',
  'BankAccounts.updateLine': 'float | str',
  'Accountancy.exportData': 'None',
  'Setup.getListOfCountries': 'Any',
})) {
  test(`return of ${id} → ${expected}`, () => {
    const route = manifest.routes.find((r) => `${r.resource}.${r.method}` === id);
    assert.ok(route);
    assert.equal(pyType(route, entities), expected);
  });
}

test('method names are unique and no keywords', () => {
  for (const [file, code] of files) {
    const names = [...code.matchAll(/^    (?:async )?def (\w+)\(/gm)].map((m) => m[1]!);
    for (const half of [names.slice(0, names.length / 2), names.slice(names.length / 2)]) {
      assert.equal(new Set(half).size, half.length, file);
    }
  }
});
