import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { after, test } from 'node:test';
import { DolibarrApiError } from '../../src/index.ts';
import { connect, needsWrites } from './env.ts';

const dolibarr = connect();
const prefix = `sdk-test-${randomUUID().slice(0, 8)}`;
const created: { label: string; remove: () => Promise<unknown> }[] = [];

/** Remembers a new record, so that it is deleted even when a test fails. */
async function track(label: string, id: Promise<number>, remove: (id: number) => Promise<unknown>): Promise<number> {
  const value = Number(await id);
  assert.ok(value > 0, `${label} was not created`);
  created.push({ label: `${label} ${value}`, remove: () => remove(value) });
  return value;
}

after(async () => {
  const left: string[] = [];
  for (const { label, remove } of created.reverse()) {
    await remove().catch((error: unknown) => left.push(`${label}: ${String(error)}`));
  }
  assert.deepEqual(left, [], 'records left behind');
});

test('creates, reads, changes and deletes records', { skip: needsWrites }, async (t) => {
  const { thirdparties, contacts, products, invoices, documents } = dolibarr;
  let customer = 0;

  await t.test('customer', async () => {
    customer = await track(
      'customer',
      thirdparties.create({ name: `${prefix} Größe & Co`, client: 1, code_client: 'auto' }),
      (id) => thirdparties.delete(id),
    );
    assert.equal((await thirdparties.get(customer)).name, `${prefix} Größe & Co`);
    await thirdparties.update(customer, { name: `${prefix} renamed` });
    assert.equal((await thirdparties.get(customer)).name, `${prefix} renamed`);
  });

  await t.test('contact', async () => {
    const id = await track('contact', contacts.create({ lastname: prefix, socid: customer }), (c) => contacts.delete(c));
    const contact = await contacts.get(id);
    assert.equal(contact.lastname, prefix);
    assert.equal(Number(contact.socid), customer);
  });

  await t.test('products, iterated page by page', async () => {
    const ids: number[] = [];
    for (const n of [1, 2]) {
      const ref = `${prefix}-${n}`;
      ids.push(await track('product', products.create({ ref, label: `Test ${n}`, type: 0 }), (p) => products.delete(p)));
    }
    assert.equal(Number((await products.getByRef(`${prefix}-1`)).id), ids[0]);

    const query = { limit: 1, sqlfilters: `(t.ref:like:'${prefix}%')` };
    const found = await Array.fromAsync(products.iterate(query));
    assert.deepEqual(found.map((p) => Number(p.id)), ids);
    const { data, pagination } = await products.listPage(query);
    assert.equal(data.length, 1);
    assert.equal(pagination.total, 2);
    assert.equal(pagination.page_count, 2);
  });

  await t.test('document round trip', async () => {
    const content = Buffer.from('Größe\n');
    const file = { modulepart: 'product', original_file: `${prefix}-1/note.txt` };
    await documents.upload({
      filename: 'note.txt',
      modulepart: 'product',
      ref: `${prefix}-1`,
      filecontent: content.toString('base64'),
      fileencoding: 'base64',
    });
    const answer = await documents.download(file);
    assert.equal(answer.encoding, 'base64');
    assert.deepEqual(Buffer.from(answer.content, 'base64'), content);
    await documents.delete(file);
    await assert.rejects(documents.download(file), (e) => e instanceof DolibarrApiError && e.status === 404);
  });

  // The invoice stays a draft: validated invoices cannot be deleted safely.
  await t.test('draft invoice with a line', async () => {
    const id = await track(
      'invoice',
      invoices.create({ socid: customer, type: 0, date: Math.floor(Date.now() / 1000) }),
      (i) => invoices.delete(i),
    );
    const line = Number(await invoices.createLine(id, { desc: 'Work', qty: 2, subprice: 50, tva_tx: 20 }));
    assert.ok(line > 0);
    assert.equal(Number((await invoices.get(id)).total_ht), 100);
    await invoices.updateLine(id, line, { desc: 'Work', qty: 3, subprice: 50, tva_tx: 20 });
    const lines = await invoices.getLines(id);
    assert.deepEqual(lines.map((l) => Number(l.qty)), [3]);
    await invoices.deleteLine(id, line);
    assert.deepEqual(await invoices.getLines(id), []);
  });

  await t.test('deleted record', async () => {
    const id = Number(await contacts.create({ lastname: `${prefix} gone`, socid: customer }));
    await contacts.delete(id);
    await assert.rejects(contacts.get(id), (e) => e instanceof DolibarrApiError && e.status === 404);
  });
});
