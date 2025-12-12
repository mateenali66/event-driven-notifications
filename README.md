# Event-Driven Notification System

A reliable, scalable notification system built with AWS CDK and TypeScript. Supports multiple channels (email, SMS, webhooks, Slack) with automatic retries and dead letter queue handling.

> **Blog Post**: [Building a Reliable Notification System That Never Loses a Message](docs/BLOG.md)

## Architecture

![Architecture Diagram](docs/notification-architecture.png)

## Features

- **Multi-channel support**: Email (SES), SMS (SNS), Webhooks, Slack
- **Reliable delivery**: Automatic retries with exponential backoff
- **Dead letter queue**: Failed messages are captured for investigation
- **Alerting**: Slack notifications for delivery failures
- **Scalable**: Serverless architecture scales automatically
- **Infrastructure as Code**: Fully defined with AWS CDK

## Quick Start

### Prerequisites

- Node.js 18+
- AWS CLI configured
- AWS CDK CLI (`npm install -g aws-cdk`)

### Installation

```bash
npm install
```

### Deploy

```bash
# Deploy to dev
npm run deploy

# Deploy to prod
npm run deploy:prod
```

### Sending Notifications

Publish a message to the SNS topic:

```bash
aws sns publish \
  --topic-arn arn:aws:sns:us-east-1:123456789:notification-topic-dev \
  --message '{
    "id": "notif-001",
    "channel": "email",
    "recipient": "user@example.com",
    "subject": "Hello!",
    "body": "This is a test notification"
  }'
```

Or use the AWS SDK in your application:

```typescript
import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';

const sns = new SNSClient({});

await sns.send(new PublishCommand({
  TopicArn: process.env.NOTIFICATION_TOPIC_ARN,
  Message: JSON.stringify({
    id: crypto.randomUUID(),
    channel: 'email',
    recipient: 'user@example.com',
    subject: 'Welcome!',
    body: 'Thanks for signing up.',
  }),
}));
```

## Notification Payload

```typescript
interface NotificationPayload {
  id: string;                    // Unique identifier
  channel: 'email' | 'sms' | 'webhook' | 'slack';
  recipient: string;             // Email, phone (+E.164), URL, or webhook URL
  subject?: string;              // Required for email
  body: string;                  // Message content
  metadata?: Record<string, string>;  // Optional metadata
}
```

### Channel-specific options

**Email:**
```json
{
  "channel": "email",
  "recipient": "user@example.com",
  "subject": "Subject line",
  "body": "Plain text body",
  "htmlBody": "<p>HTML body</p>",
  "replyTo": "support@example.com"
}
```

**SMS:**
```json
{
  "channel": "sms",
  "recipient": "+14155551234",
  "body": "Your code is 123456"
}
```

**Webhook:**
```json
{
  "channel": "webhook",
  "recipient": "https://api.example.com/webhook",
  "body": "Event payload",
  "headers": { "X-Secret": "xxx" },
  "httpMethod": "POST"
}
```

**Slack:**
```json
{
  "channel": "slack",
  "recipient": "https://hooks.slack.com/services/...",
  "body": "Fallback text",
  "blocks": [{ "type": "section", "text": { "type": "mrkdwn", "text": "*Hello*" }}]
}
```

## Configuration

Set these environment variables or use AWS Secrets Manager:

| Variable | Description |
|----------|-------------|
| `FROM_EMAIL` | SES verified sender email |
| `SLACK_WEBHOOK_URL` | Slack webhook for DLQ alerts |

## Development

```bash
# Build TypeScript
npm run build

# Run tests
npm test

# Synthesize CloudFormation
npm run synth
```

## Project Structure

```
.
├── infra/                  # CDK infrastructure
│   ├── app.ts             # CDK app entry
│   └── notification-stack.ts
├── src/
│   ├── adapters/          # Channel adapters (email, sms, etc.)
│   ├── handlers/          # Lambda handlers
│   ├── lib/               # Shared utilities
│   └── types/             # TypeScript types
├── examples/              # Sample payloads
└── scripts/               # Build scripts
```

## Retry Strategy

Messages are retried up to 3 times with exponential backoff:
- Attempt 1: Immediate
- Attempt 2: ~1 second delay
- Attempt 3: ~2 second delay

After 3 failures, the message goes to the Dead Letter Queue.

## Monitoring

- CloudWatch Logs for each Lambda function
- DLQ processor sends Slack alerts on failures
- Add CloudWatch alarms for: DLQ depth, Lambda errors, SES bounces

## License

MIT
