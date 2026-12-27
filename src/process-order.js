import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, PutCommand } from '@aws-sdk/lib-dynamodb';
import { log } from './log.js';

export function buildHandler({ db, tableName }) {
  async function save(record) {
    const order = JSON.parse(record.body);
    try {
      await db.send(
        new PutCommand({
          TableName: tableName,
          Item: order,
          ConditionExpression: 'attribute_not_exists(orderId)',
        }),
      );
      log('info', 'order saved', { orderId: order.orderId });
    } catch (error) {
      // SQS can deliver a message more than once. The order is already saved, so this is a success.
      if (error.name !== 'ConditionalCheckFailedException') throw error;
      log('info', 'duplicate message ignored', { orderId: order.orderId });
    }
  }

  return async (event) => {
    const results = await Promise.allSettled(event.Records.map(save));

    // Only the failed messages go back to the queue.
    const batchItemFailures = results.flatMap((result, index) => {
      if (result.status === 'fulfilled') return [];
      const { messageId } = event.Records[index];
      log('error', 'order failed', { messageId, error: result.reason.name });
      return [{ itemIdentifier: messageId }];
    });
    return { batchItemFailures };
  };
}

export const handler = buildHandler({
  db: DynamoDBDocumentClient.from(new DynamoDBClient({})),
  tableName: process.env.TABLE_NAME,
});
