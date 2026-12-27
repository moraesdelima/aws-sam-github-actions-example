#!/usr/bin/env bash
# Creates an order in a deployed stack and waits until it can be read back.
set -euo pipefail

stack_name="$1"
api_url=$(aws cloudformation describe-stacks --stack-name "$stack_name" \
  --query "Stacks[0].Outputs[?OutputKey=='ApiUrl'].OutputValue" --output text)

signed_curl() {
  curl --silent --show-error --max-time 15 \
    --aws-sigv4 "aws:amz:$AWS_REGION:execute-api" \
    --user "$AWS_ACCESS_KEY_ID:$AWS_SECRET_ACCESS_KEY" \
    --header "x-amz-security-token: $AWS_SESSION_TOKEN" "$@"
}

status=$(curl --silent --max-time 15 --output /dev/null --write-out '%{http_code}' "$api_url/orders/any")
[[ "$status" == 403 ]] || { echo "Expected 403 without a signature, got $status"; exit 1; }
echo "Request without a signature was refused"

order_id=$(signed_curl --fail-with-body "$api_url/orders" --header 'content-type: application/json' \
  --data '{"customerId":"smoke-test","items":[{"sku":"book","quantity":1}]}' | jq --exit-status --raw-output .orderId)
echo "Order accepted: $order_id"

for _ in {1..15}; do
  if signed_curl --fail "$api_url/orders/$order_id" 2>/dev/null | jq --exit-status '.customerId == "smoke-test"' >/dev/null; then
    echo "Order saved and read back"
    exit 0
  fi
  sleep 2
done
echo "The order was not saved in time"
exit 1
