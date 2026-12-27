import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient, GetCommand } from '@aws-sdk/lib-dynamodb';
import { json } from './http.js';

export function buildHandler({ db, tableName }) {
  return async (event) => {
    const { orderId } = event.pathParameters;
    const { Item } = await db.send(new GetCommand({ TableName: tableName, Key: { orderId } }));
    return Item ? json(200, Item) : json(404, { errors: ['order not found'] });
  };
}

export const handler = buildHandler({
  db: DynamoDBDocumentClient.from(new DynamoDBClient({})),
  tableName: process.env.TABLE_NAME,
});
