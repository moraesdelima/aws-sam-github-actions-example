import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOrder, validateOrder } from '../src/order.js';

const valid = { customerId: 'customer-1', items: [{ sku: 'book', quantity: 2 }] };

test('accepts a valid order', () => {
  assert.deepEqual(validateOrder(valid), []);
});

for (const [name, input] of [
  ['null', null],
  ['an array', []],
  ['a missing customer', { items: valid.items }],
  ['no items', { ...valid, items: [] }],
  ['too many items', { ...valid, items: Array(51).fill(valid.items[0]) }],
  ['a null item', { ...valid, items: [null] }],
  ['a zero quantity', { ...valid, items: [{ sku: 'book', quantity: 0 }] }],
  ['a text quantity', { ...valid, items: [{ sku: 'book', quantity: '2' }] }],
]) {
  test(`rejects ${name}`, () => {
    assert.notDeepEqual(validateOrder(input), []);
  });
}

test('drops unknown fields', () => {
  const order = createOrder({ ...valid, admin: true }, { id: 'id-1', now: new Date(0) });
  assert.deepEqual(order, {
    orderId: 'id-1',
    customerId: 'customer-1',
    items: [{ sku: 'book', quantity: 2 }],
    createdAt: '1970-01-01T00:00:00.000Z',
  });
});
