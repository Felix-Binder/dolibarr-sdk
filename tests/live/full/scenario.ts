import type { Dolibarr } from '../../../src/index.ts';
import type { Recorder } from './harness.ts';

const DAY = 86_400;
const text = (value: string) => Buffer.from(value).toString('base64');
const num = (value: unknown): number => Number(value);

/** Everything the areas share. */
interface Base {
  customer: number;
  other: number;
  contact: number;
  user: number;
  product: number;
  component: number;
  service: number;
  warehouse: number;
  bank: number;
  bank2: number;
}

export async function runAll(api: Dolibarr, rec: Recorder): Promise<void> {
  const base = await setUp(api, rec);
  await readDictionaries(api);
  await users(api, rec, base);
  await thirdparties(api, rec, base);
  await contacts(api, rec, base);
  await categories(api, rec, base);
  await products(api, rec, base);
  await stock(api, rec, base);
  await banks(api, rec, base);
  await sales(api, rec, base);
  await invoices(api, rec, base);
  await purchasing(api, rec, base);
  await contractsAndInterventions(api, rec, base);
  await manufacturing(api, rec, base);
  await projects(api, rec, base);
  await humanResources(api, rec, base);
  await members(api, rec, base);
  await communication(api, rec, base);
  await documents(api, rec, base);
  await administration(api, rec);
}

async function setUp(api: Dolibarr, rec: Recorder): Promise<Base> {
  const p = rec.prefix;
  const thirdparty = (name: string) => ({
    name: `${p} ${name}`,
    ref_ext: `${p}-${name}`,
    client: 3,
    fournisseur: 1,
    code_client: 'auto',
    code_fournisseur: 'auto',
    email: `${p}-${name}@example.com`,
    country_id: 41,
  });
  const customer = await api.thirdparties.create(thirdparty('main'));
  rec.own('customer', customer, () => api.thirdparties.delete(customer));
  const other = await api.thirdparties.create(thirdparty('other'));
  rec.own('customer', other, () => api.thirdparties.delete(other));
  const contact = await api.contacts.create({ lastname: p, firstname: 'Test', socid: customer, email: `${p}@example.com` });
  rec.own('contact', contact, () => api.contacts.delete(contact));
  const user = await api.users.create({ login: p, lastname: p, email: `${p}-user@example.com`, pass: `Aa1!${p}xyz`, employee: 1 });
  rec.own('user', user, () => api.users.delete(user));

  const makeProduct = async (name: string, type: number): Promise<number> => {
    const id = await api.products.create({ ref: `${p}-${name}`, ref_ext: `${p}-${name}-ext`, label: name, type, price: 10, price_base_type: 'HT', tva_tx: 20, status: 1, status_buy: 1 });
    rec.own('product', id, () => api.products.delete(id));
    return id;
  };
  const product = await makeProduct('product', 0);
  const component = await makeProduct('component', 0);
  const service = await makeProduct('service', 1);
  // Stays in the instance: Dolibarr refuses to delete a warehouse through the API, see known.ts.
  const warehouse = await api.warehouses.create({ label: `${p}-wh`, ref: `${p}-wh`, statut: 1 });

  const makeBank = async (name: string): Promise<number> => {
    const id = await api.bankAccounts.create({ ref: `${p}${name}`, label: `${p} ${name}`, type: 1, courant: 1, currency_code: 'EUR', country_id: 41, date_solde: rec.now - DAY });
    rec.own('bank account', id, () => api.bankAccounts.delete(id));
    return id;
  };
  return { customer, other, contact, user, product, component, service, warehouse, bank: await makeBank('A'), bank2: await makeBank('B') };
}

async function readDictionaries(api: Dolibarr): Promise<void> {
  const { setup, status } = api;
  await status.get();
  await setup.getAvailability();
  await setup.getListOfCivilities();
  await setup.getListOfContactTypes();
  await setup.getListOfCountries({ limit: 1 });
  await setup.getCountryByID(1);
  await setup.getCountryByCode('AT');
  await setup.getCountryByISO('AUT');
  await setup.getListOfCurrencies();
  await setup.getListOfEventTypes();
  await setup.getListOfExpenseReportsTypes();
  await setup.getListOfHolidayTypes();
  await setup.getListOfIncoterms();
  await setup.getListOfLegalForm();
  await setup.getListOfMeasuringUnits();
  await setup.getListOfPublicHolidays();
  const regions = await setup.getListOfRegions<{ id: number; code_region: string }[]>({ limit: 1 });
  await setup.getRegionByID(regions?.[0]?.id ?? 1);
  await setup.getRegionByCode(regions?.[0]?.code_region ?? 1);
  await setup.getListOfStaff();
  const states = await setup.getListOfStates<{ id: number; code_departement: string }[]>({ limit: 1 });
  await setup.getStateByID(states?.[0]?.id ?? 1);
  await setup.getStateByCode(states?.[0]?.code_departement ?? 1);
  await setup.getListOfTowns();
  await setup.getListOfVAT();
  await setup.getListOfSocialNetworks();
  await setup.getOrderingMethods();
  await setup.getOrderingOrigins();
  await setup.getPaymentTerms();
  await setup.getPaymentTypes();
  await setup.getShippingModes();
  await setup.getThirdpartiesTypes();
  await setup.getTicketsCategories();
  await setup.getTicketsSeverities();
  await setup.getTicketsTypes();
}

async function users(api: Dolibarr, rec: Recorder, { user, other }: Base): Promise<void> {
  const p = rec.prefix;
  await api.users.list({ limit: 2 });
  await api.users.get(user);
  await api.users.getInfo();
  await api.users.getByLogin(p);
  await api.users.getByEmail(`${p}-user@example.com`);
  await api.users.update(user, { firstname: 'Changed' });
  const group = await api.users.createGroups({ name: `${p}-group` });
  await api.users.listGroups({ limit: 2 });
  await api.users.infoGroups(group);
  await api.users.updateGroups(group, { note: 'changed' });
  await api.users.setGroup(user, group);
  await api.users.getGroups(user);
  await api.users.removeUserFromGroup(user, group);
  await api.users.deleteGroups(group);

  // Rows of llx_c_action_trigger: 1 is COMPANY_CREATE.
  const created = await api.users.createUserNotification<{ id: number }>(user, { event: 1, socid: other, type: 'email' });
  await api.users.getUserNotification(user);
  await api.users.updateUserNotification(user, created?.id, { event: 2, socid: other, type: 'email' });
  await api.users.deleteUserNotification(user, created?.id);
  const byCode = await api.users.createUserNotificationByCode<{ id: number }>(user, 'BILL_VALIDATE', { socid: other, type: 'email' });
  // Dolibarr stores them for the customer instead of the user, so they are removed there.
  for (const n of [created, byCode]) if (n) await api.thirdparties.deleteCompanyNotification(other, n.id);

  await api.auth.login({ login: p, password: `Aa1!${p}xyz` });
  await api.auth.loginUnsecured({ login: p, password: `Aa1!${p}xyz` });
  await api.users.setPassword(user, { send_password: false });
}

async function thirdparties(api: Dolibarr, rec: Recorder, { customer, user }: Base): Promise<void> {
  const p = rec.prefix;
  const t = api.thirdparties;
  await t.list({ limit: 2 });
  await t.listPage({ limit: 2 });
  await t.get(customer);
  await t.update(customer, { barcode: `${rec.now}`, note_public: 'changed' });
  await t.getByEmail(`${p}-main@example.com`);
  await t.getByBarcode(`${rec.now}`);
  await t.addRepresentative(customer, user);
  await t.getSalesRepresentatives(customer);
  await t.deleteRepresentative(customer, user);
  await t.setThirdpartyPriceLevel(customer, 1);
  await t.getOutStandingProposals(customer);
  await t.getOutStandingOrder(customer);
  await t.getOutStandingInvoices(customer);
  await t.getFixedAmountDiscounts(customer);

  const bank = await t.createCompanyBankAccount<{ id: number }>(customer, {
    label: p,
    bank: 'Test',
    iban: 'AT611904300234573201',
    bic: 'BKAUATWW',
    proprio: p,
    default_rib: 1,
  });
  await t.getCompanyBankAccount(customer);
  await t.updateCompanyBankAccount(customer, bank?.id, { label: `${p} changed` });
  await t.generateBankAccountDocument(customer, bank?.id, 'sepamandate');
  await t.deleteCompanyBankAccount(customer, bank?.id);

  const notification = await t.createCompanyNotification<{ id: number }>(customer, { event: 1, socid: customer, type: 'email' });
  await t.getCompanyNotification(customer);
  await t.updateCompanyNotification(customer, notification?.id, { event: 2, socid: customer, type: 'email' });
  await t.deleteCompanyNotification(customer, notification?.id);
  const byCode = await t.createCompanyNotificationByCode<{ id: number }>(customer, 'BILL_VALIDATE', { type: 'email' });
  if (byCode) await t.deleteCompanyNotification(customer, byCode.id);

  const account = (site: string, key: string) => ({ site, login: `${p}-${key}`, key_account: `${p}-${key}`, status: 1 });
  await t.createSocieteAccount(customer, account('stripe', 'a'));
  await t.getSocieteAccounts(customer);
  await t.getSocieteByAccounts('stripe', `${p}-a`);
  await t.updateSocieteAccountForSite(customer, 'stripe', { login: `${p}-changed` });
  await t.deleteSocieteAccountForSite(customer, 'stripe');
  await t.createSocieteAccountForSite(customer, 'stripe', { key_account: `${p}-b`, login: `${p}-b`, status: 1 });
  await t.deleteSocieteAccounts(customer);

  const twin = await t.create({ name: `${p} twin`, client: 1, code_client: 'auto' });
  await t.merge(customer, twin);
  const gone = await t.create({ name: `${p} gone`, client: 1, code_client: 'auto' });
  await t.delete(gone);
}

async function contacts(api: Dolibarr, rec: Recorder, { customer, contact }: Base): Promise<void> {
  const p = rec.prefix;
  await api.contacts.list({ limit: 2 });
  await api.contacts.get(contact);
  await api.contacts.getByEmail(`${p}@example.com`);
  await api.contacts.update(contact, { poste: 'Tester' });
  const extra = await api.contacts.create({ lastname: `${p} login`, socid: customer, email: `${p}-l@example.com` });
  const login = await api.contacts.createUser(extra, { login: `${p}l`, password: `Aa1!${p}xyz` });
  await api.users.delete(login);
  await api.contacts.delete(extra);
}

async function categories(api: Dolibarr, rec: Recorder, base: Base): Promise<void> {
  const p = rec.prefix;
  const c = api.categories;
  const make = async (type: string): Promise<number> => {
    const id = await c.create({ label: `${p}-${type}`, type });
    rec.own(`category ${type}`, id, () => c.delete(id));
    return id;
  };
  const productCategory = await make('product');
  const customerCategory = await make('customer');
  const supplierCategory = await make('supplier');
  const contactCategory = await make('contact');
  await c.list({ limit: 2 });
  await c.get(productCategory);
  await c.update(productCategory, { description: 'changed' });
  await c.linkObjectById(productCategory, 'product', base.product);
  await c.getListForObject(base.product, 'product');
  await c.getListForObject('product', base.product);
  await c.getObjects(productCategory, { type: 'product' });
  await api.products.getCategories(base.product);
  await c.unlinkObjectById(productCategory, 'product', base.product);
  await c.linkObjectByRef(productCategory, 'product', `${p}-product`);
  await c.unlinkObjectByRef(productCategory, 'product', `${p}-product`);

  const { thirdparties: t, contacts: k } = api;
  await t.addCategory(base.customer, customerCategory);
  await t.getCategories(base.customer);
  await t.deleteCategory(base.customer, customerCategory);
  await t.addSupplierCategory(base.customer, supplierCategory);
  await t.getSupplierCategories(base.customer);
  await t.deleteSupplierCategory(base.customer, supplierCategory);
  await k.addCategory(base.contact, contactCategory);
  await k.getCategories(base.contact);
  await k.deleteCategory(base.contact, contactCategory);
}

async function products(api: Dolibarr, rec: Recorder, base: Base): Promise<void> {
  const p = rec.prefix;
  const r = api.products;
  const { product, component } = base;
  await r.list({ limit: 2 });
  await r.get(product);
  await r.update(product, { barcode: `9${rec.now}`, description: 'changed' });
  await r.getByRef(`${p}-product`);
  await r.getByRefExt(`${p}-product-ext`);
  await r.getByBarcode(`9${rec.now}`);
  await r.addSubproducts(product, { subproduct_id: component, qty: 2 });
  await r.getSubproducts(product);
  await r.deleteSubproducts(product, component);
  await r.getCustomerPricesPerSegment(product);
  await r.getCustomerPricesPerCustomer(product);
  await r.getCustomerPricesPerQuantity(product);
  const price = await r.addPurchasePrice(component, {
    qty: 1,
    buyprice: 5,
    price_base_type: 'HT',
    fourn_id: base.customer,
    availability: 0,
    ref_fourn: `${p}-s`,
    tva_tx: 20,
  });
  await r.getPurchasePrices(component);
  await r.getSupplierProducts({ supplier: base.customer });
  await r.deletePurchasePrice(component, price);
  await r.createContact(product, base.contact, 'CUSTOMER', { source: 'external' });
  await r.getContacts(product);
  await r.deleteContact(product, base.contact, 'CUSTOMER');

  const ref = p.toUpperCase();
  const attribute = await r.addAttributes({ ref, label: p, ref_ext: `${p}-attr` });
  rec.own('attribute', attribute, () => r.deleteAttributes(attribute));
  await r.getAttributes({ limit: 2 });
  await r.getAttributeById(attribute);
  await r.getAttributesByRef(ref);
  await r.getAttributesByRefExt(`${p}-attr`);
  await r.updateAttributes(attribute, { label: `${p} changed` });
  const red = await r.addAttributeValue(attribute, { ref: 'RED', value: 'Red' });
  const blue = await r.addAttributeValue(attribute, { ref: 'BLUE', value: 'Blue' });
  await r.addAttributeValue(attribute, { ref: 'GREEN', value: 'Green' });
  await r.getAttributeValues(attribute);
  await r.getAttributeValuesByRef(ref);
  await r.getAttributeValueById(red);
  await r.getAttributeValueByRef(attribute, 'RED');
  await r.updateAttributeValue(red, { value: 'Dark red' });
  await r.deleteAttributeValueByRef(attribute, 'GREEN');
  const parent = await r.create({ ref: `${p}-parent`, label: 'parent', type: 0 });
  rec.own('product', parent, () => r.delete(parent));
  const impact = { weight_impact: 0, price_impact: 1, price_impact_is_percent: false };
  const redProduct = await r.addVariant(parent, { ...impact, features: { [attribute]: red } });
  const blueProduct = await r.addVariantByProductRef(`${p}-parent`, { ...impact, features: { [attribute]: blue } });
  // Both answer with the id of the new product, which outlives its variant. The methods below want the id of the variant.
  for (const id of [redProduct, blueProduct]) rec.own('product', id, () => r.delete(num(id)));
  const variants = ((await r.getVariants<{ id: number }[]>(parent)) ?? []).map((v) => num(v.id));
  await r.getVariantsByProdRef(`${p}-parent`);
  await r.updateVariant(variants[0] ?? 0, { variation_price: 2 });
  for (const id of variants) await r.deleteVariant(id);
  await r.deleteAttributeValueById(red);
  await r.deleteAttributeValueById(blue);
}

async function stock(api: Dolibarr, rec: Recorder, base: Base): Promise<void> {
  const p = rec.prefix;
  await api.warehouses.list({ limit: 2 });
  await api.warehouses.get(base.warehouse);
  await api.warehouses.update(base.warehouse, { description: 'changed' });
  await api.warehouses.delete(base.warehouse);
  for (const id of [base.product, base.component]) {
    const movement = await api.stockMovements.create({ product_id: id, warehouse_id: base.warehouse, qty: 100, label: p, movementcode: p });
    await api.stockMovements.get(movement);
  }
  await api.stockMovements.list({ limit: 2 });
  await api.products.getStock(base.product);
  await api.warehouses.listProducts(base.warehouse);
  const lot = await api.productlots.create({ fk_product: base.component, batch: p });
  rec.own('lot', lot, () => api.productlots.delete(lot));
  await api.productlots.list({ limit: 2 });
  await api.productlots.get(lot);
  await api.productlots.update(lot, { note_public: 'changed' });
}

async function banks(api: Dolibarr, rec: Recorder, { bank, bank2 }: Base): Promise<void> {
  const b = api.bankAccounts;
  await b.list({ limit: 2 });
  await b.get(bank);
  await b.update(bank, { comment: 'changed' });
  const line = await b.addLine(bank, { date: `${rec.now}`, type: 'VIR', label: rec.prefix, amount: 1000 });
  await b.getLines(bank);
  await b.getDetailAccountLine(line);
  await b.updateLine(bank, line, { label: `${rec.prefix} changed` });
  await b.addLink(bank, line, { url_id: 1, url: 'http://example.com/x', label: rec.prefix, type: 'payment' });
  await b.getLinks(bank, line);
  await b.getBalance(bank);
  await b.transfer({ bankaccount_from_id: bank, bankaccount_to_id: bank2, date: `${rec.now}`, description: rec.prefix, amount: 5 });
  await b.deleteLine(bank, line);
  const extra = await b.create({ ref: `${rec.prefix}C`, label: 'C', type: 1, courant: 1, currency_code: 'EUR', country_id: 41, date_solde: rec.now });
  await b.delete(extra);
}

async function sales(api: Dolibarr, rec: Recorder, base: Base): Promise<void> {
  const p = rec.prefix;
  const line = { desc: p, qty: 2, subprice: 10, tva_tx: 20, fk_product: base.product, product_type: 0 };
  const role = 'CUSTOMER';

  const q = api.proposals;
  const draft = await q.create({ socid: base.customer, date: rec.now, duree_validite: 15, ref_ext: `${p}-q` });
  await q.list({ limit: 2 });
  await q.get(draft);
  await q.update(draft, { note_public: 'changed', ref_ext: `${p}-q` });
  await q.getByRefExt(`${p}-q`);
  const quoteLine = await q.createLine(draft, line);
  await q.createLines(draft, [line, line]);
  await q.getLines(draft);
  await q.updateLine(draft, quoteLine, { ...line, qty: 3 });
  await q.deleteLine(draft, quoteLine);
  await q.createContact(draft, base.contact, role, { source: 'external' });
  await q.getContacts(draft);
  await q.deleteContact(draft, base.contact, role);
  await q.validate(draft);
  await q.setToDraft(draft);
  await q.validate(draft);
  // Provisional refs contain parentheses, which Dolibarr blocks in a path.
  await q.getByRef(String((await q.get(draft))?.ref));
  await q.close(draft, { status: 2 });
  const order = num((await api.orders.createOrderFromProposal<{ id: number }>(draft))?.id);
  await q.setInvoiced(draft);
  rec.own('proposal', draft, () => q.delete(draft));

  const o = api.orders;
  if (order) rec.own('order', order, () => o.delete(order));
  const plain = await o.create({ socid: base.customer, date: rec.now, ref_ext: `${p}-o`, lines: [line] });
  rec.own('order', plain, () => o.delete(plain));
  await o.list({ limit: 2 });
  await o.get(plain);
  await o.getByRefExt(`${p}-o`);
  await o.update(plain, { note_public: 'changed' });
  const extra = await o.createLine(plain, line);
  await o.getLines(plain);
  await o.getLine(plain, extra);
  await o.updateLine(plain, extra, { ...line, qty: 1 });
  await o.deleteLine(plain, extra);
  await o.createContact(plain, base.contact, role, { source: 'external' });
  await o.getContacts(plain);
  await o.deleteContact(plain, base.contact, role);
  await o.validate(plain, { idwarehouse: base.warehouse });
  await o.setToDraft(plain, { idwarehouse: base.warehouse });
  await o.validate(plain, { idwarehouse: base.warehouse });

  await o.getByRef(String((await o.get(plain))?.ref));

  const s = api.shipments;
  const quick = await o.createOrderShipment(plain, base.warehouse);
  await o.getOrderShipments(plain);
  if (quick) await s.delete(quick);
  const orderLine = num((await o.getLines(plain))?.[0]?.id);
  const shipment = await s.create({
    socid: base.customer,
    origin_id: plain,
    origin_type: 'commande',
    origin: 'commande',
    date_shipping: rec.now,
    lines: [
      { origin_line_id: orderLine, fk_elementdet: orderLine, fk_element: plain, element_type: 'commande', qty: 1, entrepot_id: base.warehouse, rang: 1 },
      { origin_line_id: orderLine, fk_elementdet: orderLine, fk_element: plain, element_type: 'commande', qty: 1, entrepot_id: base.warehouse, rang: 2 },
    ],
  });
  rec.own('shipment', shipment, () => s.delete(shipment));
  await s.list({ limit: 2 });
  const sent = await s.get(shipment);
  await s.update(shipment, { note_public: 'changed' });
  const sentLines = (sent?.lines ?? []) as { id: number }[];
  await s.deleteLine(shipment, sentLines.at(-1)?.id ?? 0);
  await s.validate(shipment);
  await s.close(shipment);

  await o.close(plain);
  await o.reopen(plain);
  await o.setInvoiced(plain);
  const invoice = await api.invoices.createInvoiceFromOrder<{ id: number }>(plain);
  if (invoice) rec.own('invoice', invoice.id, () => api.invoices.delete(num(invoice.id)));
}

async function invoices(api: Dolibarr, rec: Recorder, base: Base): Promise<void> {
  const p = rec.prefix;
  const i = api.invoices;
  const line = { desc: p, qty: 1, subprice: 100, tva_tx: 0, fk_product: base.service, product_type: 1 };
  const make = async (extra: object = {}): Promise<number> => {
    const id = await i.create({ socid: base.other, type: 0, date: rec.now, cond_reglement_id: 1, lines: [line], ...extra });
    rec.own('invoice', id, async () => {
      await i.setToDraft(id);
      return i.delete(id);
    });
    return id;
  };
  const invoice = await make({ ref_ext: `${p}-i` });
  await i.list({ limit: 2 });
  await i.listPage({ limit: 2 });
  await i.get(invoice);
  await i.getByRefExt(`${p}-i`);
  await i.update(invoice, { note_public: 'changed' });
  const extra = await i.createLine(invoice, line);
  await i.getLines(invoice);
  await i.updateLine(invoice, extra, { ...line, qty: 2 });
  await i.deleteLine(invoice, extra);
  await i.createContact(invoice, base.contact, 'BILLING', { source: 'external' });
  await i.getContacts(invoice);
  await i.deleteContact(invoice, base.contact, 'BILLING');
  await i.addContact(invoice, { fk_socpeople: base.contact, type_contact: 'SHIPPING', source: 'external' });
  await i.deleteContact(invoice, base.contact, 'SHIPPING');
  await i.validate(invoice);
  await i.setToDraft(invoice);
  await i.validate(invoice);
  await i.getByRef(String((await i.get(invoice))?.ref));
  await api.thirdparties.getInvoicesQualifiedForReplacement(base.other);
  await api.thirdparties.getInvoicesQualifiedForCreditNote(base.other);
  await i.setToPaid(invoice, { close_code: 'abandon', close_note: p });
  await i.setToUnpaid(invoice);
  const payment = await i.addPayment(invoice, { datepaye: `${rec.now}`, paymentid: 2, closepaidinvoices: 'yes', accountid: base.bank });
  await i.getPayments(invoice);
  await i.updatePayment(payment, { num_payment: p });
  await api.paiements.list({ limit: 2 });
  await api.paiements.get(payment);
  await api.paiements.update(payment, { num_payment: `${p}x` });

  const second = await make();
  await i.validate(second);
  const spread = await i.addPaymentDistributed({
    arrayofamounts: { [second]: { amount: '40', multicurrency_amount: '' } },
    datepaye: `${rec.now}`,
    paymentid: 2,
    closepaidinvoices: 'no',
    accountid: base.bank,
  });
  await i.setToUnpaid(invoice);
  for (const id of [payment, spread]) if (id) await api.paiements.delete(id);

  // Credit note → discount → used on other invoices.
  const credit = await i.create({ socid: base.other, type: 2, date: rec.now, fk_facture_source: invoice, lines: [{ ...line, subprice: -100 }] });
  await i.validate(credit);
  await i.markAsCreditAvailable(credit);
  await i.getDiscount(credit);
  const discounts = async () =>
    ((await api.thirdparties.getFixedAmountDiscounts<{ id?: number; rowid?: number }[]>(base.other, { filter: 'none' })) ?? []).map((d) => num(d.id ?? d.rowid));
  const [whole] = await discounts();
  await api.thirdparties.splitDiscount(base.other, whole ?? 0, { amount_ttc_1: 60, amount_ttc_2: 40 });
  const parts = await discounts();
  const target = await make();
  // Registered after the target, so that it goes first: its discounts block the target.
  rec.own('credit note', credit, async () => {
    await i.setToDraft(target);
    for (const l of (await i.getLines(target)) ?? []) if (l.fk_remise_except) await i.deleteLine(target, num(l.id));
    await i.setToDraft(credit);
    return i.delete(credit);
  });
  await i.useDiscount(target, parts[0] ?? 0);
  await i.validate(target);
  await i.useCreditNote(target, parts[1] ?? 0);

  await i.listTemplateInvoices({ limit: 2 });
  await i.getTemplateInvoice(1);
}

async function purchasing(api: Dolibarr, rec: Recorder, base: Base): Promise<void> {
  const p = rec.prefix;
  const line = { desc: p, description: p, qty: 5, subprice: 5, pu_ht: 5, tva_tx: 20, fk_product: base.component, product_type: 0 };

  const s = api.supplierInvoices;
  const invoice = await s.create({ socid: base.customer, ref_supplier: `${p}-1`, type: 0, date: rec.now, libelle: p });
  rec.own('supplier invoice', invoice, () => s.delete(invoice));
  await s.list({ limit: 2 });
  await s.get(invoice);
  await s.update(invoice, { note_public: 'changed' });
  const first = num(await s.createLine(invoice, line));
  const extra = num(await s.createLine(invoice, line));
  await s.getLines(invoice);
  await s.updateLine(invoice, first, { ...line, qty: 4 });
  await s.deleteLine(invoice, extra);
  await s.validate(invoice);
  await s.setToDraft(invoice);
  await s.validate(invoice);
  await s.setToPaid(invoice, { close_code: 'abandon', close_note: p });
  await s.setToUnpaid(invoice);
  await s.addPayment(invoice, { datepaye: rec.now, payment_mode_id: 2, closepaidinvoices: 'yes', accountid: base.bank2, amount: 1 });
  await s.getPayments(invoice);

  const o = api.supplierOrders;
  const order = await o.create({ socid: base.customer, ref_supplier: `${p}-o`, date: rec.now, lines: [line] });
  rec.own('supplier order', order, () => o.delete(order));
  await o.list({ limit: 2 });
  await o.get(order);
  await o.update(order, { note_public: 'changed' });
  await o.createLine(order, line);
  await o.createContact(order, base.contact, 'SHIPPING', 'external');
  await o.getContacts(order, { source: 'external' });
  await o.deleteContact(order, base.contact, 'SHIPPING', 'external');
  await o.validate(order, { idwarehouse: base.warehouse });
  await o.approve(order, { idwarehouse: base.warehouse });
  await o.makeOrder(order, { date: rec.now, method: 1, comment: p });
  const lines = ((await o.get(order))?.lines ?? []) as { id: number }[];

  const r = api.receptions;
  const receptionLine = (id: number | undefined) => ({ origin_line_id: id, fk_elementdet: id, fk_commandefourndet: id, fk_product: base.component, qty: 1, entrepot_id: base.warehouse, fk_entrepot: base.warehouse });
  const reception = await r.create({
    socid: base.customer,
    origin_id: order,
    origin_type: 'supplier_order',
    origin: 'supplier_order',
    lines: [receptionLine(lines[0]?.id), receptionLine(lines[1]?.id)],
  });
  rec.own('reception', reception, () => r.delete(reception));
  await r.list({ limit: 2 });
  const received = ((await r.get(reception))?.lines ?? []) as { id: number }[];
  await r.update(reception, { note_public: 'changed' });
  await r.deleteLine(reception, received.at(-1)?.id ?? 0);
  await r.validate(reception);
  await r.close(reception);
  await o.receiveOrder(order, {
    closeopenorder: 0,
    comment: p,
    lines: [{ id: lines[0]?.id, fk_product: base.component, qty: 1, warehouse: base.warehouse, price: 5, comment: '', eatby: 0, sellby: 0, batch: '', notrigger: 0 }],
  });

  const q = api.supplierProposals;
  const quote = await q.create({ socid: base.customer, lines: [line] });
  await q.list({ limit: 2 });
  await q.get(quote);
  await q.update(quote, { note_public: 'changed' });
  await q.delete(quote);
}

async function contractsAndInterventions(api: Dolibarr, rec: Recorder, base: Base): Promise<void> {
  const p = rec.prefix;
  const c = api.contracts;
  const contract = await c.create({ socid: base.customer, date_contrat: rec.now, commercial_signature_id: 1, commercial_suivi_id: 1 });
  rec.own('contract', contract, () => c.delete(contract));
  await c.list({ limit: 2 });
  await c.get(contract);
  await c.update(contract, { note_public: 'changed' });
  const line = { desc: p, qty: 1, subprice: 10, tva_tx: 20, fk_product: base.service, date_start: rec.now, date_end: rec.now + DAY };
  const service = num(await c.createLine(contract, line));
  const extra = num(await c.createLine(contract, line));
  await c.getLines(contract);
  await c.getLinesPage(contract);
  await c.updateLine(contract, service, { ...line, qty: 2 });
  await c.deleteLine(contract, extra);
  await c.validate(contract);
  await c.activateLine(contract, service, { datestart: `${rec.now}` });
  await c.unactivateLine(contract, service, { datestart: `${rec.now}` });
  const invoice = await api.invoices.createInvoiceFromContract<{ id: number }>(contract);
  if (invoice) rec.own('invoice', invoice.id, () => api.invoices.delete(num(invoice.id)));
  await c.close(contract);

  const i = api.interventions;
  const intervention = await i.create({ socid: base.customer, fk_project: 0, description: p });
  rec.own('intervention', intervention, () => i.delete(intervention));
  await i.list({ limit: 2 });
  await i.get(intervention);
  await i.update(intervention, { note_public: 'changed' });
  const work = { description: p, date: rec.now, duration: 3600 };
  await i.createLine(intervention, work);
  await i.createLine(intervention, work);
  const lines = ((await i.get(intervention))?.lines ?? []) as { id: number }[];
  await i.updateInterventionalLine(intervention, lines[0]?.id ?? 0, { ...work, duration: 7200 });
  await i.deleteInterventionalLine(intervention, lines[1]?.id ?? 0);
  await i.addContact(intervention, { fk_socpeople: base.contact, type_contact: 'CUSTOMER', source: 'external' });
  await i.getContacts(intervention);
  await i.deleteContact(intervention, base.contact, 'CUSTOMER');
  await i.validate(intervention);
  await i.setToDraft(intervention);
  await i.validate(intervention);
  await i.close(intervention);
}

async function manufacturing(api: Dolibarr, rec: Recorder, base: Base): Promise<void> {
  const p = rec.prefix;
  const b = api.boms;
  const bom = await b.create({ ref: p, label: p, fk_product: base.product, qty: 1, bomtype: 0, efficiency: 1, status: 0 });
  rec.own('bom', bom, () => b.delete(bom));
  await b.list({ limit: 2 });
  await b.get(bom);
  await b.update(bom, { description: 'changed' });
  const line = await b.createLine(bom, { fk_product: base.component, qty: 1, efficiency: 1 });
  const extra = await b.createLine(bom, { fk_product: base.service, qty: 1, efficiency: 1 });
  await b.getLines(bom);
  await b.updateLine(bom, line, { qty: 2 });
  await b.deleteLine(bom, extra);
  await b.update(bom, { status: 1 });

  const m = api.mos;
  const order = (n: number) => ({ ref: `${p}-${n}`, fk_product: base.product, fk_bom: bom, qty: 1, mrptype: 0, fk_warehouse: base.warehouse, status: 0 });
  const mo = await m.create(order(1));
  rec.own('mo', mo, () => m.delete(mo));
  await m.list({ limit: 2 });
  const read = await m.get(mo);
  await m.update(mo, { label: 'changed', status: 1 });
  const lines = (read?.lines ?? []) as { id: number; role: string }[];
  const stockLine = (role: string) => [{ objectid: lines.find((l) => l.role === role)?.id, qty: 1, fk_warehouse: base.warehouse }];
  await m.produceAndConsume(mo, {
    inventorylabel: p,
    inventorycode: p,
    autoclose: 0,
    arraytoconsume: stockLine('toconsume'),
    arraytoproduce: stockLine('toproduce'),
  });
  // Fails for orders with components, whose lines have no warehouse. So this one has none.
  const mo2 = await m.create({ ...order(2), fk_bom: undefined });
  rec.own('mo', mo2, () => m.delete(mo2));
  await m.update(mo2, { status: 1 });
  await m.produceAndConsumeAll(mo2, { inventorylabel: p, inventorycode: p, autoclose: 1 });

  await api.workstations.list({ limit: 2 });
  await api.workstations.get(1);
  await api.workstations.getByRef(p);
}

async function projects(api: Dolibarr, rec: Recorder, base: Base): Promise<void> {
  const p = rec.prefix;
  const r = api.projects;
  const project = await r.create({ ref: p, title: p, socid: base.customer, ref_ext: `${p}-p`, email_msgid: `${p}-msg`, date_start: rec.now, usage_task: 1 });
  rec.own('project', project, () => r.delete(project));
  await r.list({ limit: 2 });
  await r.get(project);
  await r.getByRef(p);
  await r.getByMsgId(`${p}-msg`);
  await r.update(project, { description: 'changed', ref_ext: `${p}-p` });
  await r.getByRefExt(`${p}-p`);
  await r.validate(project);
  await r.addToContact(project, { fk_socpeople: base.user, type_contact: 'PROJECTCONTRIBUTOR', source: 'internal' });
  await r.getContacts(project);
  await r.addToContact(project, { fk_socpeople: 1, type_contact: 'PROJECTLEADER', source: 'internal' });
  await r.getRoles(project);
  await r.deleteToContact(project, base.user, 'PROJECTCONTRIBUTOR');

  const t = api.tasks;
  const task = await t.create({ ref: `${p}-t`, label: p, fk_project: project, date_start: rec.now });
  rec.own('task', task, () => t.delete(task));
  await t.list({ limit: 2 });
  await t.get(task);
  await t.update(task, { description: 'changed' });
  await t.addContact(task, { fk_socpeople: 1, type_contact: 'TASKEXECUTIVE', source: 'internal' });
  await t.getContacts(task);
  await t.getRoles(task);
  await r.getLines(project);
  const date = new Date(rec.now * 1000).toISOString().slice(0, 19).replace('T', ' ');
  await t.addTimeSpent(task, { date, duration: 3600, user_id: 1, note: p });
  const spent = await t.getTimespent<{ timespent_line_id?: number; timespent_id?: number; id?: number }[]>(task);
  const line = spent?.[0]?.timespent_line_id ?? spent?.[0]?.timespent_id ?? spent?.[0]?.id ?? 0;
  await t.getTimeSpentByID(task, line);
  await r.getTimespent(project);
  await r.listTimespent({ limit: 2 });
  await t.updateTimeSpent(task, line, { date, duration: 1800, user_id: 1, note: p });
  await t.deleteTimeSpent(task, line);
  await t.deleteContact(task, 1, 'TASKEXECUTIVE');

  const e = api.eventAttendees;
  const attendee = (n: number) => ({ ref: `${p}-${n}`, email: `${p}${n}@example.com`, fk_project: project, fk_soc: base.customer, fk_actioncomm: 0, fk_invoice: 0, status: 0, date_subscription: rec.now, firstname: 'A', lastname: 'B' });
  const one = await e.create(attendee(1));
  await e.list({ limit: 2 });
  const seen = await e.getById(one);
  await e.updateById(one, { firstname: 'Changed' });
  await e.getByRef(String(seen?.ref));
  await e.updateByRef(String(seen?.ref), { firstname: 'Again' });
  await e.deleteByRef(String(seen?.ref));
  const two = await e.create(attendee(2));
  await e.deleteById(two);
}

async function humanResources(api: Dolibarr, rec: Recorder, base: Base): Promise<void> {
  const p = rec.prefix;
  const x = api.expenseReports;
  const makeReport = async (): Promise<number> => {
    const id = await x.create({ fk_user_author: 1, fk_user_validator: 1, date_debut: rec.now - DAY, date_fin: rec.now });
    rec.own('expense report', id, () => x.delete(id));
    return id;
  };
  const line = { date: rec.now, fk_c_type_fees: 1, qty: 1, value_unit: 10, vatrate: 0, comments: p, fk_project: 0 };
  const report = await makeReport();
  await x.list({ limit: 2 });
  await x.get(report);
  await x.update(report, { note_public: 'changed' });
  const first = await x.createLine(report, line);
  const second = await x.createLine(report, line);
  await x.getLines(report);
  await x.updateLine(report, first, { ...line, qty: 2 });
  await x.deleteLine(report, second);
  await x.validate(report);
  await x.setToDraft(report);
  await x.validate(report);
  await x.approve(report);
  const payment = await x.addPayment(report, { datepaid: rec.now, datep: rec.now, fk_typepayment: 2, accountid: base.bank, amounts: { [report]: 20 }, num_payment: p });
  await x.getAllPayments({ limit: 2 });
  await x.getPayments(payment);
  await x.updatePayment(payment, { num_payment: `${p}x` });
  const denied = await makeReport();
  await x.createLine(denied, line);
  await x.validate(denied);
  await x.deny(denied, { details: p });
  const cancelled = await makeReport();
  await x.createLine(cancelled, line);
  await x.validate(cancelled);
  await x.approve(cancelled);
  await x.cancel(cancelled, { detail: p });

  const h = api.holidays;
  const types = await api.setup.getListOfHolidayTypes<{ rowid?: number; id?: number }[]>();
  const makeHoliday = async (offset: number): Promise<number> => {
    const day = rec.now + offset * DAY;
    const id = await h.create({ fk_user: base.user, fk_validator: 1, date_debut: day, date_fin: day + DAY, halfday: 0, fk_type: num(types?.[0]?.rowid ?? types?.[0]?.id ?? 1), description: p });
    rec.own('holiday', id, () => h.delete(id));
    return id;
  };
  const holiday = await makeHoliday(20);
  await h.list({ limit: 2 });
  await h.get(holiday);
  await h.update(holiday, { description: 'changed' });
  await h.validate(holiday);
  await h.approve(holiday);
  await h.cancel(holiday);
  await h.reopen(holiday);
  const refused = await makeHoliday(40);
  await h.validate(refused);
  await h.refuse(refused, { detail_refuse: p });

  const s = api.salaries;
  const salary = await s.create({ fk_user: base.user, label: p, amount: 100, datesp: rec.now - 30 * DAY, dateep: rec.now, type_payment: 2, accountid: base.bank });
  await s.list({ limit: 2 });
  await s.get(salary);
  await s.update(salary, { label: `${p} changed` });
  const paid = await s.addPayment(salary, { paiementtype: 2, fk_typepayment: 2, datepaye: rec.now, chid: salary, amounts: { [salary]: 100 }, accountid: base.bank });
  await s.getAllPayments({ limit: 2 });
  await s.getPayments(paid);
  await s.updatePayment(paid, { num_payment: p });

  const j = api.recruitments;
  const job = await j.createJobPosition({ ref: p, label: p, qty: 1, fk_user_recruiter: 1, status: 0 });
  await j.listJobPosition({ limit: 2 });
  await j.getJobPosition(job);
  await j.updateJobPosition(job, { label: `${p} changed` });
  const candidate = await j.createCandidature({ ref: p, label: p, qty: 1, fk_user_recruiter: 1, fk_recruitmentjobposition: job, lastname: p, email: `${p}@example.com`, status: 0 });
  await j.listCandidature({ limit: 2 });
  await j.getCandidature(candidate);
  await j.updateCandidature(candidate, { firstname: 'Changed' });
  await j.deleteCandidature(candidate);
  await j.deleteJobPosition(job);
}

async function members(api: Dolibarr, rec: Recorder, base: Base): Promise<void> {
  const p = rec.prefix;
  const year = new Date().getFullYear();
  const type = await api.membersTypes.create({ label: p, subscription: 1, morphy: 'phy', vote: 1, status: 1, amount: 10 });
  rec.own('member type', type, () => api.membersTypes.delete(type));
  await api.membersTypes.list({ limit: 2 });
  await api.membersTypes.get(type);
  await api.membersTypes.update(type, { note_public: 'changed' });
  const m = api.members;
  const member = await m.create({ morphy: 'phy', typeid: type, lastname: p, firstname: 'M', socid: base.customer, login: `${p}m`, email: `${p}-main@example.com`, statut: 1 });
  rec.own('member', member, () => m.delete(member));
  await m.list({ limit: 2 });
  await m.get(member);
  await m.update(member, { town: 'Wien' });
  await m.getByThirdparty(base.customer);
  await m.getByThirdpartyEmail(`${p}-main@example.com`);
  await m.getByThirdpartyBarcode(`${rec.now}`);
  await api.thirdparties.createSocieteAccount(base.customer, { site: 'stripe', login: p, key_account: `${p}-m`, status: 1 });
  await m.getByThirdpartyAccounts('stripe', `${p}-m`);
  await api.thirdparties.deleteSocieteAccounts(base.customer);
  await m.getCategories(member);
  await m.createSubscription(member, { start_date: `${rec.now}`, end_date: `${rec.now + 365 * DAY}`, amount: 10, label: p });
  await m.getSubscriptions(member);
  await m.getNbByMonth({ year });
  await m.getNbByYear();
  await m.getAmountByMonth({ year });
  await m.getLastModifiedMembers({ max: 2 });

  const s = api.subscriptions;
  const subscription = await s.create({ fk_adherent: member, dateh: rec.now + 366 * DAY, datef: rec.now + 700 * DAY, amount: 10, note: p });
  await s.list({ limit: 2 });
  await s.get(subscription);
  await s.update(subscription, { note_public: 'changed' });
  await s.delete(subscription);

  const p1 = api.partnerships;
  const partnership = await p1.create({ ref: p, fk_soc: base.customer, fk_type: 1, date_partnership_start: rec.now, date_partnership_end: rec.now + DAY, status: 0 });
  await p1.list({ limit: 2 });
  await p1.get(partnership);
  await p1.update(partnership, { note_public: 'changed' });
  await p1.delete(partnership);

  const d = api.donations;
  const donation = await d.create({ amount: 10, socid: base.customer, firstname: 'D', lastname: p, date: rec.now, public: 0, modepaymentid: 2 });
  rec.own('donation', donation, () => d.delete(donation));
  await d.list({ limit: 2 });
  await d.get(donation);
  await d.update(donation, { note_public: 'changed' });
  await d.validate(donation);
}

async function communication(api: Dolibarr, rec: Recorder, base: Base): Promise<void> {
  const p = rec.prefix;
  const m = api.mailings;
  const mailing = await m.create({ title: p, sujet: p, body: p, email_from: `${p}@example.com`, messtype: 'email' });
  rec.own('mailing', mailing, () => m.delete(mailing));
  await m.list({ limit: 2 });
  await m.get(mailing);
  await m.update(mailing, { title: `${p} changed` });
  const target = (n: number) => ({ fk_mailing: mailing, email: `${p}-${n}@example.com`, lastname: p, firstname: `${n}`, fk_contact: 0, status: 0, statut: 0 });
  const one = await m.createTarget(mailing, target(1));
  await m.createTarget(mailing, target(2));
  await m.listTargets(mailing);
  await m.getTarget(mailing, one);
  await m.updateTarget(mailing, one, { firstname: 'Changed' });
  await m.deleteTarget(mailing, one);
  await m.validate(mailing);
  await m.resetTargetsStatus(mailing);
  await m.setToDraft(mailing);
  await m.deleteTargets(mailing);
  const copy = await m.clone<{ id: number }>(mailing);
  rec.own('mailing', copy?.id, () => m.delete(num(copy?.id)));

  const e = api.emailTemplates;
  const template = (n: number) => ({ label: `${p}-${n}`, topic: p, type_template: 'thirdparty', active: 1, private: 0, fk_user: 0, joinfiles: 0, position: 1, content: p, module: '', lang: '' });
  const first = await e.create(template(1));
  await e.list({ limit: 2 });
  await e.getById(first);
  await e.updateById(first, { topic: 'changed' });
  await e.getByLabel(`${p}-1`);
  await e.updateByLabel(`${p}-1`, { topic: 'again' });
  await e.deleteByLabel(`${p}-1`);
  const second = await e.create(template(2));
  await e.deleteById(second);

  const a = api.agendaEvents;
  const event = await a.create({ userownerid: 1, type_code: 'AC_RDV', label: p, datep: rec.now, datef: rec.now + 3600, socid: base.customer });
  await a.list({ limit: 2 });
  await a.get(event);
  await a.update(event, { label: `${p} changed` });
  await a.delete(event);

  const t = api.tickets;
  const ticket = await t.create({ subject: p, message: p, type_code: 'ISSUE', category_code: 'OTHER', severity_code: 'NORMAL', fk_soc: base.customer });
  rec.own('ticket', ticket, () => t.delete(ticket));
  await t.list({ limit: 2 });
  const read = await t.get(ticket);
  await t.getByRef(String(read?.ref));
  await t.getByTrackId(String(read?.track_id));
  await t.update(ticket, { subject: `${p} changed` });
  await t.createNewMessage({ track_id: String(read?.track_id), message: p });

  const k = api.knowledgeManagement;
  const article = await k.create({ ref: p, question: p, answer: p, lang: 'de_AT', status: 0 });
  rec.own('article', article, () => k.delete(article));
  await k.list({ limit: 2 });
  await k.get(article);
  await k.update(article, { answer: 'changed' });
  await k.getCategories(article);
  await k.validate(article);
  await k.cancel(article);
}

async function documents(api: Dolibarr, rec: Recorder, base: Base): Promise<void> {
  const p = rec.prefix;
  const file = { modulepart: 'product', original_file: `${p}-product/note.txt` };
  await api.documents.upload({ filename: 'note.txt', modulepart: 'product', ref: `${p}-product`, filecontent: text('hello'), fileencoding: 'base64' });
  await api.documents.list({ modulepart: 'product', id: base.product });
  await api.documents.download(file);
  await api.documents.delete(file);
  const invoice = await api.invoices.create({ socid: base.other, type: 0, date: rec.now });
  rec.own('invoice', invoice, () => api.invoices.delete(invoice));
  const ref = String((await api.invoices.get(invoice))?.ref);
  await api.documents.build({ modulepart: 'invoice', original_file: `${ref}/${ref}.pdf`, doctemplate: 'crabe', langcode: 'de_DE' });

  const l = api.objectLinks;
  const order = await api.orders.create({ socid: base.customer, date: rec.now });
  rec.own('order', order, () => api.orders.delete(order));
  const link = { fk_source: invoice, sourcetype: 'facture', fk_target: order, targettype: 'commande' };
  await l.create(link);
  const found = await l.getByValues(link);
  await l.getById(num(found?.id));
  await l.deleteById(num(found?.id));
  await l.create(link);
  await l.deleteByValues({ ...link, notrigger: 1 });
}

async function administration(api: Dolibarr, rec: Recorder): Promise<void> {
  const s = api.setup;
  await s.getCompany();
  await s.getEstablishments();
  await s.getEtablishmentByID(1);
  await s.getConfs();
  await s.getConf('MAIN_LANG_DEFAULT');
  await s.getCheckIntegrity({ target: 'default' });
  await s.getListOfActionTriggers();
  await s.getModulesList('core');
  const field = `${rec.prefix}f`;
  await s.createExtrafields('societe', field, { type: 'varchar', label: field, size: '20', pos: 100, unique: 0, required: 0, alwayseditable: 1, list: '1', default: '', totalizable: 0, printable: 0, langfile: '', computed: '', help: '', perms: '', param: '', entity: 1 });
  await s.getListOfExtrafields();
  await s.getExtrafields('societe', field);
  await s.updateExtrafields('societe', field, { type: 'varchar', label: `${field} changed`, size: '20', pos: 100, unique: 0, required: 0, alwayseditable: 1, list: '1', default: '', totalizable: 0, printable: 0, langfile: '', computed: '', help: '', perms: '', param: '', entity: 1 });
  await s.deleteExtrafieldsFromNames('societe', field);

  // Activating Zapier also grants its rights to the admin. The old state is restored.
  const before = new Set(await s.getModules<string[]>());
  await s.enableModules('modZapier');
  const z = api.zapier;
  await z.getModulesChoices();
  const hook = await z.create<{ id: number }>({ url: 'http://127.0.0.1:9/', event: 'create', module: 'company', action: 'create' });
  await z.list({ limit: 2 });
  await z.get(hook?.id);
  await z.delete(hook?.id);
  if (!before.has('zapier')) await s.disableModules('modZapier');

  const w = api.webhook;
  await w.listTriggers();
  // Nothing listens on this port, and status 0 keeps the target switched off.
  const target = await w.create({ ref: rec.prefix, label: rec.prefix, url: 'http://127.0.0.1:9/', trigger_codes: 'USER_LOGIN', status: 0 });
  await w.list({ limit: 2 });
  await w.get(target);
  await w.update(target, { description: 'changed' });
  await w.delete(target);

  await api.accountancy.exportData({ period: 'currentmonth', format: '1' });
  const c = api.multiCurrencies;
  const currency = await c.create({ code: 'XTS', name: rec.prefix });
  await c.list({ limit: 2 });
  await c.get(currency);
  await c.getByCode('XTS');
  await c.update(currency, { name: `${rec.prefix} changed` });
  await c.updateRate(currency, { rate: 1.5 });
  await c.getRates(currency);
  await c.delete(currency);
}
