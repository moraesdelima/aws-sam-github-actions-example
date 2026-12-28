# AWS setup for deployment

You need this only to deploy from GitHub Actions. Tests and builds work without an AWS account.

Use one AWS account for staging and another for production. [`infra/github-access.yaml`](../infra/github-access.yaml) creates the GitHub identity provider and the roles for one of them.

## 1. Create the roles

Find the repository part of the token subject. Repositories created after July 15, 2026 include numeric IDs:

| Repository | `GitHubSubject` |
|---|---|
| Created after July 15, 2026 | `repo:OWNER@OWNER_ID/REPOSITORY@REPOSITORY_ID` |
| Older | `repo:OWNER/REPOSITORY` |

`https://api.github.com/repos/OWNER/REPOSITORY` shows both IDs, in `owner.id` and `id`.

In AWS CloudShell, run this in each account, with `Stage=staging` or `Stage=production`:

```bash
aws cloudformation deploy \
  --stack-name github-access \
  --template-file infra/github-access.yaml \
  --capabilities CAPABILITY_IAM \
  --parameter-overrides Stage=staging GitHubSubject=repo:OWNER@OWNER_ID/REPOSITORY@REPOSITORY_ID

aws cloudformation describe-stacks --stack-name github-access \
  --query "Stacks[0].Outputs[].[OutputKey, OutputValue]" --output text
```

The last command prints the role ARNs for the next step.

Each role reaches only resources named after the stack, with a few exceptions noted in the template. The deployment roles can also create roles with any permissions, so whoever controls `main` can control the accounts. Protect that branch, and add a permissions boundary for real use.

The plan role cannot apply changes to the stack, but it can create and write to the SAM package bucket. For real use, limit it to reading and writing objects after the first run.

## 2. Configure GitHub

Under **Settings → Environments**, create three environments. Limit all of them to the `main` branch: the roles trust the environment, so this limit is what keeps other branches out of AWS.

| Environment | `AWS_ROLE_ARN` | Required reviewer |
|---|---|---|
| `staging` | `DeployRoleArn` from the staging account | No |
| `production-plan` | `PlanRoleArn` from the production account | No |
| `production` | `DeployRoleArn` from the production account | Yes |

Add `AWS_ROLE_ARN` and `AWS_REGION` as variables in each environment. Use the region where you created the roles. AWS accounts on the new sign-up experience work in a single assigned region.

After saving the reviewer, reload the page and check that the name is still there. If you are the only maintainer, leave **Prevent self-review** off, or nobody can approve the release.

Then, under **Settings → Secrets and variables → Actions → Variables**, add the repository variable `DEPLOY_ENABLED` with the value `true`.

## 3. Remove a stack

```bash
sam delete --stack-name orders-staging
```

The DynamoDB table stays, to protect the data. Delete it in the console if you no longer need it. The `github-access` stack and the SAM package bucket also stay, because other deployments may use them.
