import { randomUUID } from 'node:crypto';
import { SendMessageCommand, SQSClient } from '@aws-sdk/client-sqs';
import { json } from './http.js';
import { log } from './log.js';
import { createOrder, validateOrder } from './order.js';

export function buildHandler({ sqs, queueUrl, newId = randomUUID, clock = () => new Date() }) {
  return async (event) => {
    let input;
    try {
      const body = event.isBase64Encoded
        ? Buffer.from(event.body ?? '', 'base64').toString('utf8')
        : event.body;
      input = JSON.parse(body ?? '');
    } catch {
      return json(400, { errors: ['body must be valid JSON'] });
    }

    const errors = validateOrder(input);
    if (errors.length > 0) return json(400, { errors });

    const order = createOrder(input, { id: newId(), now: clock() });
    await sqs.send(new SendMessageCommand({ QueueUrl: queueUrl, MessageBody: JSON.stringify(order) }));

    log('info', 'order accepted', { orderId: order.orderId });
    return json(202, { orderId: order.orderId });
  };
}

export const handler = buildHandler({ sqs: new SQSClient({}), queueUrl: process.env.QUEUE_URL });
