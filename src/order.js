const MAX_ITEMS = 50;

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isText = (value, max) => typeof value === 'string' && value.trim() !== '' && value.length <= max;

/** Returns a list of problems. An empty list means the order is valid. */
export function validateOrder(input) {
  if (!isObject(input)) return ['body must be a JSON object'];

  const errors = [];
  if (!isText(input.customerId, 100)) errors.push('customerId must be text with 1 to 100 characters');

  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > MAX_ITEMS) {
    errors.push(`items must have 1 to ${MAX_ITEMS} entries`);
    return errors;
  }

  input.items.forEach((item, index) => {
    if (!isText(item?.sku, 100)) errors.push(`items[${index}].sku must be text with 1 to 100 characters`);
    if (!Number.isInteger(item?.quantity) || item.quantity < 1 || item.quantity > 1000) {
      errors.push(`items[${index}].quantity must be an integer from 1 to 1000`);
    }
  });
  return errors;
}

/** Keeps only the known fields, so callers cannot store extra data. */
export function createOrder({ customerId, items }, { id, now }) {
  return {
    orderId: id,
    customerId: customerId.trim(),
    items: items.map(({ sku, quantity }) => ({ sku: sku.trim(), quantity })),
    createdAt: now.toISOString(),
  };
}
