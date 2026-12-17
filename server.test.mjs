import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from './server.mjs';

async function start(t) {
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const base = `http://127.0.0.1:${server.address().port}`;
  return (path, options) => fetch(base + path, options);
}

function patch(status) {
  return { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) };
}

test('the order API returns seeded, synthetic display records', async t => {
  const request = await start(t);
  const response = await request('/api/orders');
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const { orders } = await response.json();
  assert.equal(orders.length, 6);
  assert.equal(new Set(orders.map(order => order.id)).size, 6);
  assert.ok(orders.every(order => Number.isInteger(order.total)));
  assert.deepEqual(Object.keys(orders[0]).sort(), ['city', 'id', 'product', 'status', 'total']);
});

test('an order advances one step and the change is visible on the next read', async t => {
  const request = await start(t);
  const response = await request('/api/orders/OD-1001', patch('packed'));
  assert.equal(response.status, 200);
  assert.equal((await response.json()).order.status, 'packed');
  const { orders } = await (await request('/api/orders')).json();
  assert.equal(orders.find(order => order.id === 'OD-1001').status, 'packed');
});

test('skipping, moving backward, and advancing delivered orders return a conflict', async t => {
  const request = await start(t);
  for (const [id, status] of [['OD-1001', 'shipped'], ['OD-1002', 'pending'], ['OD-1004', 'pending']]) {
    const response = await request('/api/orders/' + id, patch(status));
    assert.equal(response.status, 409);
    assert.match((await response.json()).error, /next fulfillment step/);
  }
});

test('invalid requests return clear status codes', async t => {
  const request = await start(t);
  assert.equal((await request('/api/orders/missing', patch('packed'))).status, 404);
  assert.equal((await request('/api/orders/OD-1001', patch('unknown'))).status, 400);
  assert.equal((await request('/api/orders/OD-1001', { method: 'PATCH', body: '{}' })).status, 415);
  assert.equal((await request('/api/orders/OD-1001', { ...patch('packed'), body: '{' })).status, 400);
  assert.equal((await request('/api/orders/OD-1001', { ...patch('packed'), body: ' '.repeat(2050) })).status, 413);
  const wrongMethod = await request('/api/orders', { method: 'POST' });
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.headers.get('allow'), 'GET');
});

test('an independent server starts from the original seed state', async t => {
  const first = await start(t);
  await first('/api/orders/OD-1001', patch('packed'));
  const second = await start(t);
  const { orders } = await (await second('/api/orders')).json();
  assert.equal(orders.find(order => order.id === 'OD-1001').status, 'pending');
});

test('static serving excludes application source files', async t => {
  const request = await start(t);
  assert.equal((await request('/server.mjs')).status, 404);
});
