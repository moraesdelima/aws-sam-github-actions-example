/** One JSON object per line, so CloudWatch Logs Insights can query the fields. */
export const log = (level, message, fields = {}) =>
  console.log(JSON.stringify({ level, message, ...fields }));
