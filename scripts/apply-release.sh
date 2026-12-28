#!/usr/bin/env bash
# Applies the change set from the dry run. CloudFormation refuses it if the stack changed in the meantime.
set -euo pipefail

stack_name="$1"
change_set="$2"

status=$(aws cloudformation describe-stacks --stack-name "$stack_name" --query "Stacks[0].StackStatus" --output text)
operation=update
[[ "$status" == REVIEW_IN_PROGRESS ]] && operation=create

aws cloudformation execute-change-set --stack-name "$stack_name" --change-set-name "$change_set"
if ! aws cloudformation wait "stack-$operation-complete" --stack-name "$stack_name"; then
  aws cloudformation describe-stack-events --stack-name "$stack_name" --max-items 50 --output table \
    --query "StackEvents[?contains(ResourceStatus, 'FAILED')].[LogicalResourceId, ResourceStatus, ResourceStatusReason]"
  exit 1
fi
echo "$stack_name: $operation complete"
