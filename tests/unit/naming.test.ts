import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadManifest } from '../../tools/generate/manifest.ts';
import { buildModel, methodName, resourceKey } from '../../tools/generate/naming.ts';

const manifest = loadManifest();
const model = buildModel(manifest);

function find(key: string, name: string) {
  const method = model.find((r) => r.key === key)?.methods.find((m) => m.name === name);
  assert.ok(method, `${key}.${name}`);
  return method;
}

test('resource keys', () => {
  assert.equal(resourceKey('SupplierOrders'), 'supplierOrders');
  assert.equal(resourceKey('Invoices'), 'invoices');
  assert.equal(resourceKey('Login'), 'auth');
});

for (const [php, sdk] of Object.entries({
  'Invoices.index': 'list',
  'Invoices.indexTemplateInvoices': 'listTemplateInvoices',
  'Invoices.get': 'get',
  'Invoices.getLines': 'getLines',
  'Invoices.post': 'create',
  'Invoices.postLine': 'createLine',
  'Invoices.put': 'update',
  'Invoices.putLine': 'updateLine',
  'Invoices.delete': 'delete',
  'Invoices.deleteLine': 'deleteLine',
  'Invoices.settodraft': 'setToDraft',
  'Invoices.settopaid': 'setToPaid',
  'Invoices.settounpaid': 'setToUnpaid',
  'Orders.setinvoiced': 'setInvoiced',
  'Products.delSubproducts': 'deleteSubproducts',
  'Login.index': 'login',
  'Login.loginUnsecured': 'loginUnsecured',
  'Status.index': 'get',
  'Documents.index': 'download',
  'Documents.getDocumentsListByElement': 'list',
  'Documents.post': 'upload',
  'Documents.builddoc': 'build',
  'EmailTemplates.putbyLabel': 'updateByLabel',
  'EmailTemplates.deleteByLAbel': 'deleteByLabel',
  'Setup.getListOfsocialNetworks': 'getListOfSocialNetworks',
  'Thirdparties.splitdiscount': 'splitDiscount',
  'Thirdparties.createSocieteAccount': 'createSocieteAccount',
  'Thirdparties.postSocieteAccount': 'createSocieteAccountForSite',
  'Thirdparties.putSocieteAccount': 'updateSocieteAccountForSite',
  'Thirdparties.deleteSocieteAccount': 'deleteSocieteAccountForSite',
  'Webhook.listOfTriggers': 'listTriggers',
})) {
  test(`${php} becomes ${sdk}`, () => {
    const [resource, method] = php.split('.');
    const route = manifest.routes.find((r) => r.resource === resource && r.method === method);
    assert.ok(route);
    assert.equal(methodName(route), sdk);
  });
}

test('covers all endpoints with unique, valid names', () => {
  assert.equal(model.length, 49);
  assert.equal(model.flatMap((r) => r.methods).length, 577);
  for (const { key, methods } of model) {
    // Names the generator adds on top of the endpoints count as taken, too.
    const names = [...methods.flatMap((m) => (m.paged ? [m.name, `${m.name}Page`] : [m.name])), 'iterate'];
    assert.equal(new Set(names.map((n) => n.toLowerCase())).size, names.length, key);
    for (const name of names) assert.match(name, /^[a-z][A-Za-z0-9]*$/);
  }
});

test('marks the 37 endpoints with pagination and hides the switch', () => {
  const methods = model.flatMap((r) => r.methods);
  assert.equal(methods.filter((m) => m.paged).length, 37);
  assert.ok(methods.every((m) => m.queryParams.every((p) => p.name !== 'pagination_data')));
});

test('orders path parameters as in the path', () => {
  const { pathParams } = find('supplierOrders', 'createContact');
  assert.deepEqual(pathParams.map((p) => p.name), ['id', 'contactid', 'type', 'source']);
});

test('separates raw bodies from named body parameters', () => {
  assert.equal(find('invoices', 'create').rawBody, true);
  const upload = find('documents', 'upload');
  assert.equal(upload.rawBody, false);
  assert.ok(upload.bodyParams.some((p) => p.name === 'filecontent'));
});

test('rejects an override that matches no endpoint', () => {
  const routes = manifest.routes.filter((r) => r.method !== 'builddoc');
  assert.throws(() => buildModel({ ...manifest, routes }), /Documents\.builddoc/);
});
