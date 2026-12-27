# AWS setup for deployment

You need this only to deploy from GitHub Actions. Tests and builds work without an AWS account.

## 1. Create the deployment role

[`infra/github-access.yaml`](../infra/github-access.yaml) creates the GitHub identity provider and one role that only the chosen environment of your repository can use. Run it once per AWS account, ideally with staging and production in separate accounts.

Find the repository part of the token subject. Repositories created after July 15, 2026 include numeric IDs:

| Repository | `GitHubSubject` |
|---|---|
| Created after July 15, 2026 | `repo:OWNER@OWNER_ID/REPOSITORY@REPOSITORY_ID` |
| Older | `repo:OWNER/REPOSITORY` |

`https://api.github.com/repos/OWNER/REPOSITORY` shows both IDs, in `owner.id` and `id`.

In AWS CloudShell:

```bash
aws cloudformation deploy \
  --stack-name github-access \
  --template-file infra/github-access.yaml \
  --capabilities CAPABILITY_IAM \
  --parameter-overrides Stage=staging GitHubSubject=repo:OWNER@OWNER_ID/REPOSITORY@REPOSITORY_ID

aws cloudformation describe-stacks --stack-name github-access \
  --query "Stacks[0].Outputs[0].OutputValue" --output text
```

The last command prints the role ARN for the next step.

The role reaches only resources named after the stack, with a few exceptions noted in the template. It can also create roles with any permissions, so whoever controls `main` can control the account. Protect that branch, and add a permissions boundary for real use.

## 2. Configure GitHub

Under **Settings → Environments**, create `staging` and `production`. In each one, add these variables:

| Variable | Example |
|---|---|
| `AWS_ROLE_ARN` | `arn:aws:iam::ACCOUNT_ID:role/github-access-DeployRole-EXAMPLE` |
| `AWS_REGION` | `us-east-2` |

Use the region where you created the deployment role. AWS accounts on the new sign-up experience work in a single assigned region.

In both, limit deployments to the `main` branch. In `production`, also add a required reviewer.

Then, under **Settings → Secrets and variables → Actions → Variables**, add the repository variable `DEPLOY_ENABLED` with the value `true`.

## 3. Remove the staging stack

```bash
sam delete --stack-name orders-staging
```

The DynamoDB table stays, to protect the data. Delete it in the console if you no longer need it. The `github-access` stack and the SAM package bucket also stay, because other deployments may use them.
