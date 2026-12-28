import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadManifest } from '../../tools/generate/manifest.ts';
import { ENTITY_BY_RESOURCE, fieldType, inputType, returnType } from '../../tools/generate/types.ts';

const manifest = loadManifest();
const entities = new Set(Object.keys(manifest.entities));

for (const [php, ts] of Object.entries({
  int: 'number',
  integer: 'number',
  float: 'number',
  string: 'string',
  'datetime|string': 'string',
  DateTime: 'string',
  bool: 'boolean',
  'int|null': 'number | null',
  array: 'Record<string, unknown> | unknown[]',
  mixed: 'unknown',
})) {
  test(`input ${php} → ${ts}`, () => assert.equal(inputType(php), ts));
}

for (const [php, ts] of Object.entries({
  int: 'number | string | null',
  '?int': 'number | string | null',
  'int<0,1>': 'number | string | null',
  "integer|''|null": 'number | string | null',
  'float|string': 'number | string | null',
  '?float': 'number | string | null',
  string: 'string | null',
  '?string': 'string | null',
  bool: 'boolean | number | string | null',
  '?Societe': 'Societe | null',
  'Contact|null': 'Contact | null',
  'Contact[]': 'Contact[] | null',
  'array<string,mixed>': 'unknown',
  'array{a:int|string,b:int}': 'unknown',
  'CommandeFournisseurLigne[]': 'CommandeFournisseurLigne[] | null',
  'PaymentExpenseReport[]': 'unknown',
  mixed: 'unknown',
})) {
  test(`field ${php} → ${ts}`, () => assert.equal(fieldType(php, entities), ts));
}

for (const [php, ts] of Object.entries({
  'Invoices.get': 'Facture',
  'Invoices.getByRef': 'Facture',
  'Invoices.index': 'Facture[]',
  'Invoices.post': 'number',
  'Invoices.getTemplateInvoice': 'FactureRec',
  'Invoices.indexTemplateInvoices': 'FactureRec[]',
  'Invoices.getLines': 'CommonInvoiceLine[]',
  'Orders.get': 'Commande',
  'Orders.getLine': 'OrderLine',
  'Orders.getLines': 'OrderLine[]',
  'Products.get': 'Product',
  'Products.getByBarcode': 'Product',
  'Products.getContacts': 'unknown',
  'Thirdparties.getSocieteByAccounts': 'Societe',
  'Users.infoGroups': 'UserGroup',
  'Users.listGroups': 'UserGroup[]',
  'Projects.getLines': 'Task[]',
  'Thirdparties.delete': 'SuccessResponse',
  'Status.index': 'StatusResponse',
  'Login.index': 'LoginResponse',
  'Accountancy.exportData': 'void',
  'AgendaEvents.put': 'ActionComm | false',
  'Productlots.put': 'Productlot | false',
  'SupplierInvoices.put': 'FactureFournisseur | false',
  'SupplierOrders.put': 'CommandeFournisseur | false',
  'Documents.index': 'DocumentContent',
  'Documents.builddoc': 'DocumentContent',
  'BankAccounts.getLines': 'AccountLine[]',
  'Recruitments.getCandidature': 'RecruitmentCandidature',
  'Recruitments.indexCandidature': 'RecruitmentCandidature[]',
  'Recruitments.indexJobPosition': 'RecruitmentJobPosition[]',
  'Users.getInfo': 'User',
  // Documented as int, but Dolibarr passes the string of its database driver through.
  'BankAccounts.updateLine': 'number | string',
  'Tickets.postNewMessage': 'number | string',
  'Setup.getListOfCountries': 'unknown',
})) {
  test(`return of ${php} → ${ts}`, () => {
    const [resource, method] = php.split('.');
    const route = manifest.routes.find((r) => r.resource === resource && r.method === method);
    assert.ok(route);
    assert.equal(returnType(route, entities), ts, route.returns);
  });
}

test('maps resources to known entities only', () => {
  const resources = new Set(manifest.routes.map((r) => r.resource));
  for (const [resource, entity] of Object.entries(ENTITY_BY_RESOURCE)) {
    assert.ok(resources.has(resource), resource);
    assert.ok(entities.has(entity), entity);
  }
});
