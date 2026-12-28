# Serverless orders API with AWS SAM and GitHub Actions

[![CI](https://github.com/moraesdelima/aws-sam-github-actions-example/actions/workflows/ci.yml/badge.svg)](https://github.com/moraesdelima/aws-sam-github-actions-example/actions/workflows/ci.yml)

A small, complete example of a serverless service and its pipeline: infrastructure as code, tests, automatic deployment to staging, and production releases that a person starts.

It is a demonstration with made-up data, not code from a client or employer.

**Status:** every push to `main` is tested, built, and deployed to a staging environment on AWS. After each staging deployment, the pipeline creates an order, reads it back, and checks that unsigned requests are refused. Version 1.0.0 was the first production release.

## How it works

```mermaid
flowchart LR
  Client -->|POST /orders| API[API Gateway]
  API --> Create[Lambda: create order]
  Create --> Queue[(SQS queue)]
  Queue --> Process[Lambda: process order]
  Process --> Table[(DynamoDB)]
  Queue -.->|after 5 failures| DLQ[(Dead-letter queue)]
  DLQ -.-> Alarm[CloudWatch alarm]
  Client -->|GET /orders/id| API
  API --> Get[Lambda: get order]
  Get --> Table
```

`POST /orders` checks the order, puts it in a queue, and answers `202` with an ID. A second function saves it. Until then, `GET /orders/{orderId}` answers `404`.

## Pipeline

```mermaid
flowchart LR
  PR[Pull request] --> Check[Test, validate, build]
  Check --> Merge[Merge to main]
  Merge --> Staging[Automatic deployment to staging]
  Staging --> DryRun[Release: version check and dry run]
  DryRun --> Person{A person approves}
  Person --> Production[Production]
  Production --> Tag[Version tag]
```

| Workflow | When it runs |
|---|---|
| [`ci.yml`](.github/workflows/ci.yml) | Every pull request and every push to `main` |
| [`release.yml`](.github/workflows/release.yml) | When a person starts it |
| [`build.yml`](.github/workflows/build.yml) | Called by the other two, so both build the same way |

### Releasing a version

1. Raise the version in a pull request: `npm --prefix src version minor --no-git-tag-version`.
2. After staging passes, open **Actions → Release → Run workflow**.
3. Read the dry run in the run summary. If **Replaced** is `True` or `Conditional`, check that resource first.
4. Approve the production job, or reject it to change nothing.

The release stops if the version is not newer than the last tag, or if staging did not pass for that commit. It also stops before production if GitHub has no record of an approval, for example because the environment has no required reviewer. After approval, it applies the change set from the dry run instead of calculating a new one. CloudFormation refuses that change set if the stack changed while the release was waiting.

If a release fails, start a new **Release** run instead of re-running the failed job, because the change set may already be used. If the first creation of the stack fails, delete `orders-production` before you try again. If the check says that CI has not passed, wait for it, or release from a commit where it ran: `[skip ci]` in a commit message skips it.

The list can include a resource that only refers to a changed one and stays the same in the end. If the stack does not exist yet, the first dry run leaves an empty stack in review.

## Design decisions

- **Queue between the API and the database.** If saving fails, the message is retried instead of the customer's order being lost.
- **Safe retries.** SQS can deliver a message twice. A conditional write keeps the first copy and ignores the second.
- **Partial failures.** If one message in a batch fails, only that message is retried.
- **No public access.** Callers must sign requests with AWS credentials. The API also limits the request rate.
- **Minimum permissions.** Each function's own policy allows one action on one resource. Reading the queue and writing logs use AWS managed policies.
- **No stored AWS keys.** GitHub Actions gets short-lived credentials through OpenID Connect.
- **Separate roles before and after approval.** The dry run uses a role that can prepare a change set but not apply it.
- **Build without AWS access.** Tests and dependencies run in a job that cannot request AWS credentials.
- **Check after deployment.** Staging creates a real order, reads it back, and confirms that unsigned requests are refused.
- **Pinned actions.** Workflows reference exact commits, so a changed tag cannot change the pipeline.

## Run it locally

You need Node.js 22 or later. The tests do not call AWS.

```bash
npm ci
npm test
```

To validate and build the template, install the [AWS SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html) and Node.js 24:

```bash
sam validate --lint --region us-east-1
sam build
```

## Deploy it

Follow [docs/aws-setup.md](docs/aws-setup.md) to connect GitHub Actions to your AWS account. AWS may charge for the resources.

After a deployment, use the `ApiUrl` stack output and AWS credentials with `execute-api:Invoke` permission:

```bash
curl "$API_URL/orders" \
  --aws-sigv4 "aws:amz:$AWS_REGION:execute-api" \
  --user "$AWS_ACCESS_KEY_ID:$AWS_SECRET_ACCESS_KEY" \
  --header "x-amz-security-token: $AWS_SESSION_TOKEN" \
  --header "content-type: application/json" \
  --data '{"customerId":"customer-1","items":[{"sku":"book","quantity":2}]}'
```

## Before real use

This example leaves out what depends on the business: user sign-in, a notification target for the alarm, and access to orders by customer.
