# AWS setup for deployment

You need this only to deploy from GitHub Actions. Tests and builds work without an AWS account.

## 1. Add GitHub as an identity provider

In IAM, add an OpenID Connect provider:

- Provider URL: `https://token.actions.githubusercontent.com`
- Audience: `sts.amazonaws.com`

## 2. Create one role per environment

Use separate roles for staging and production, ideally in separate AWS accounts. This trust policy lets only the `staging` environment of your repository use the role:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Federated": "arn:aws:iam::ACCOUNT_ID:oidc-provider/token.actions.githubusercontent.com"
      },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": {
          "token.actions.githubusercontent.com:aud": "sts.amazonaws.com",
          "token.actions.githubusercontent.com:sub": "repo:OWNER/REPOSITORY:environment:staging"
        }
      }
    }
  ]
}
```

If AWS rejects the token, compare `sub` with the value your repository sends. GitHub lets you customize it.

The role needs permission to manage the services in `template.yaml`, the IAM roles of the functions, CloudFormation, and the S3 bucket that SAM uses for packages. Start narrow and add only what a failed deployment asks for.

## 3. Configure GitHub

Under **Settings → Environments**, create `staging` and `production`. In each one, add these variables:

| Variable | Example |
|---|---|
| `AWS_ROLE_ARN` | `arn:aws:iam::ACCOUNT_ID:role/orders-staging-deploy` |
| `AWS_REGION` | `us-east-1` |

In `production`, limit deployments to the `main` branch and add a required reviewer.

Then, under **Settings → Secrets and variables → Actions → Variables**, add the repository variable `DEPLOY_ENABLED` with the value `true`.

## 4. Remove everything

```bash
sam delete --stack-name orders-staging
```

The DynamoDB table stays, to protect the data. Delete it in the console if you no longer need it.
