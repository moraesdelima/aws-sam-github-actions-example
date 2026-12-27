#!/usr/bin/env bash
# Usage: deploy.sh <staging|production> <dry-run|apply>
# A dry run uploads the package and lists what would change, but does not change the stack's resources.
set -euo pipefail

stage="$1"
mode="$2"
stack_name="orders-$stage"
summary="${GITHUB_STEP_SUMMARY:-/dev/null}"

args=(
  --stack-name "$stack_name"
  --parameter-overrides "Stage=$stage"
  --capabilities CAPABILITY_IAM
  --resolve-s3
  --no-confirm-changeset
  --no-fail-on-empty-changeset
)

case "$mode" in
  apply)
    sam deploy "${args[@]}"
    ;;
  dry-run)
    output=$(sam deploy "${args[@]}" --no-execute-changeset | tee /dev/stderr)
    change_set=$(sed -nE 's|.*:changeSet/([^/]+)/.*|\1|p' <<<"$output" | head -n 1)

    echo "## Dry run: $stack_name" | tee -a "$summary"
    if [[ -z "$change_set" ]]; then
      if ! grep -q "No changes to deploy" <<<"$output"; then
        echo "Could not find the change set in the SAM output." >&2
        exit 1
      fi
      echo "No changes to deploy." | tee -a "$summary"
      exit 0
    fi
    trap 'aws cloudformation delete-change-set --stack-name "$stack_name" --change-set-name "$change_set"' EXIT

    {
      echo "Nothing was changed. An apply would do this:"
      echo
      echo "| Action | Resource | Type | Replaced |"
      echo "|---|---|---|---|"
      aws cloudformation describe-change-set --stack-name "$stack_name" --change-set-name "$change_set" --output json |
        jq --raw-output '.Changes[].ResourceChange
          | "| \(.Action) | \(.LogicalResourceId) | \(.ResourceType) | \(.Replacement // "-") |"'
    } | tee -a "$summary"
    ;;
  *)
    echo "Unknown mode: $mode" >&2
    exit 2
    ;;
esac
