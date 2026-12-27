import assert from 'node:assert/strict';
import { test } from 'node:test';

// The SDK clients need a region when the modules load. No test calls AWS.
process.env.AWS_REGION ??= 'us-east-1';
const createOrder = await import('../src/create-order.js');
const processOrder = await import('../src/process-order.js');
const getOrder = await import('../src/get-order.js');

const input = { customerId: 'customer-1', items: [{ sku: 'book', quantity: 2 }] };

function fakeClient(reply = () => ({})) {
  const calls = [];
  return {
    calls,
    send: async (command) => {
      calls.push(command.input);
      return reply(command.input);
    },
  };
}

const failWith = (name) => {
  throw Object.assign(new Error(name), { name });
};

test('POST sends a valid order to the queue and returns 202', async () => {
  const sqs = fakeClient();
  const handler = createOrder.buildHandler({
    sqs, queueUrl: 'queue', newId: () => 'id-1', clock: () => new Date(0),
  });

  const response = await handler({ body: JSON.stringify(input) });

  assert.equal(response.statusCode, 202);
  assert.deepEqual(JSON.parse(response.body), { orderId: 'id-1' });
  assert.equal(sqs.calls[0].QueueUrl, 'queue');
  assert.equal(JSON.parse(sqs.calls[0].MessageBody).orderId, 'id-1');
});

test('POST reads a base64 body', async () => {
  const sqs = fakeClient();
  const handler = createOrder.buildHandler({ sqs, queueUrl: 'queue' });
  const body = Buffer.from(JSON.stringify(input)).toString('base64');
  assert.equal((await handler({ body, isBase64Encoded: true })).statusCode, 202);
});

for (const body of [undefined, '{', '{}']) {
  test(`POST returns 400 for body ${body} and sends nothing`, async () => {
    const sqs = fakeClient();
    const handler = createOrder.buildHandler({ sqs, queueUrl: 'queue' });
    assert.equal((await handler({ body })).statusCode, 400);
    assert.equal(sqs.calls.length, 0);
  });
}

const record = (messageId, body) => ({ messageId, body });

test('the consumer returns only the failed messages', async () => {
  const db = fakeClient(({ Item }) => (Item.orderId === 'bad' ? failWith('ServiceUnavailable') : {}));
  const handler = processOrder.buildHandler({ db, tableName: 'orders' });

  const result = await handler({
    Records: [
      record('m1', '{"orderId":"good"}'),
      record('m2', '{"orderId":"bad"}'),
      record('m3', 'not json'),
    ],
  });

  assert.deepEqual(result, { batchItemFailures: [{ itemIdentifier: 'm2' }, { itemIdentifier: 'm3' }] });
});

test('the consumer treats a duplicate message as a success', async () => {
  const db = fakeClient(() => failWith('ConditionalCheckFailedException'));
  const handler = processOrder.buildHandler({ db, tableName: 'orders' });
  const result = await handler({ Records: [record('m1', '{"orderId":"id-1"}')] });
  assert.deepEqual(result, { batchItemFailures: [] });
});

test('GET returns the order, or 404', async () => {
  const db = fakeClient(({ Key }) => (Key.orderId === 'id-1' ? { Item: { orderId: 'id-1' } } : {}));
  const handler = getOrder.buildHandler({ db, tableName: 'orders' });
  assert.equal((await handler({ pathParameters: { orderId: 'id-1' } })).statusCode, 200);
  assert.equal((await handler({ pathParameters: { orderId: 'other' } })).statusCode, 404);
});
