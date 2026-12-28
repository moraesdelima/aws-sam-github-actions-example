#!/usr/bin/env bash
# Prepares a change set and lists what it would do. The stack's resources stay the same.
set -euo pipefail

stack_name="$1"
version="$2"
summary="${GITHUB_STEP_SUMMARY:-/dev/null}"

output=$(sam deploy --stack-name "$stack_name" --parameter-overrides Stage=production \
  --capabilities CAPABILITY_IAM --resolve-s3 --no-execute-changeset --no-fail-on-empty-changeset | tee /dev/stderr)
change_set=$(sed -nE 's|.*(arn:[^ ]*:changeSet/[^ ]+).*|\1|p' <<<"$output" | head -n 1)

echo "## Dry run: version $version" | tee -a "$summary"
if [[ -z "$change_set" ]]; then
  if ! grep -q "No changes to deploy" <<<"$output"; then
    echo "Could not find the change set in the SAM output." >&2
    exit 1
  fi
  echo "No changes on AWS. Approval only creates the tag." | tee -a "$summary"
  exit 0
fi

changes=$(aws cloudformation describe-change-set --change-set-name "$change_set" --output json)
{
  echo "Nothing has changed yet. Approval applies this to \`$stack_name\`:"
  echo
  echo "| Action | Resource | Type | Replaced |"
  echo "|---|---|---|---|"
  jq --raw-output '.Changes[].ResourceChange
    | "| \(.Action) | \(.LogicalResourceId) | \(.ResourceType) | \(.Replacement // "-") |"' <<<"$changes"
} | tee -a "$summary"
# The name is enough to find it later, and leaves the account ID out of the job output.
echo "change-set=$(cut -d/ -f2 <<<"$change_set")" >>"${GITHUB_OUTPUT:-/dev/null}"
