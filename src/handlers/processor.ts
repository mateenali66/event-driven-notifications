import { SQSEvent, SQSBatchResponse, SQSBatchItemFailure } from 'aws-lambda';
import { NotificationPayload, NotificationChannel, DeliveryResult } from '../types';
import { EmailAdapter } from '../adapters/email';
import { SmsAdapter } from '../adapters/sms';
import { WebhookAdapter } from '../adapters/webhook';
import { SlackAdapter } from '../adapters/slack';

// Initialize adapters once (outside handler for connection reuse)
const emailAdapter = new EmailAdapter();
const smsAdapter = new SmsAdapter();
const webhookAdapter = new WebhookAdapter();
const slackAdapter = new SlackAdapter();

type AdapterMap = {
  [K in NotificationChannel]: {
    send: (payload: NotificationPayload) => Promise<DeliveryResult>;
  };
};

const adapters: AdapterMap = {
  email: emailAdapter,
  sms: smsAdapter,
  webhook: webhookAdapter,
  slack: slackAdapter,
};

export const handler = async (event: SQSEvent): Promise<SQSBatchResponse> => {
  console.log(`Processing ${event.Records.length} notification(s)`);

  const failures: SQSBatchItemFailure[] = [];

  // Process messages in parallel - risky but faster
  // If one fails, we report it as a batch item failure so SQS can retry just that one
  const results = await Promise.allSettled(
    event.Records.map(async (record) => {
      const messageId = record.messageId;

      try {
        const payload = parsePayload(record.body);
        console.log(`[${messageId}] Processing ${payload.channel} notification to ${payload.recipient}`);

        const adapter = adapters[payload.channel];
        if (!adapter) {
          // This shouldn't happen if validation is working, but just in case
          throw new Error(`Unknown channel: ${payload.channel}`);
        }

        const result = await adapter.send(payload);

        if (result.success) {
          console.log(`[${messageId}] Delivered successfully: ${result.messageId}`);
        } else {
          // Adapter returned failure - throw to trigger retry
          throw new Error(result.error || 'Delivery failed');
        }

        return { messageId, result };
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : 'Unknown error';
        console.error(`[${messageId}] Failed: ${errorMsg}`);

        // Report as failed so SQS retries this specific message
        failures.push({ itemIdentifier: messageId });

        return { messageId, error: errorMsg };
      }
    })
  );

  // Log summary
  const succeeded = results.filter((r) => r.status === 'fulfilled').length;
  const failed = failures.length;
  console.log(`Batch complete: ${succeeded} succeeded, ${failed} failed`);

  return {
    batchItemFailures: failures,
  };
};

function parsePayload(body: string): NotificationPayload {
  try {
    const parsed = JSON.parse(body);

    // Handle SNS envelope if present (shouldn't be with rawMessageDelivery, but defensive)
    const payload = parsed.Message ? JSON.parse(parsed.Message) : parsed;

    // Basic validation - could use zod or something but keeping it simple
    if (!payload.id || !payload.channel || !payload.recipient || !payload.body) {
      throw new Error('Missing required fields');
    }

    if (!['email', 'sms', 'webhook', 'slack'].includes(payload.channel)) {
      throw new Error(`Invalid channel: ${payload.channel}`);
    }

    return {
      ...payload,
      attemptCount: (payload.attemptCount || 0) + 1,
      lastAttemptAt: new Date().toISOString(),
    };
  } catch (error) {
    // Bad payload - this will go to DLQ after retries
    const msg = error instanceof Error ? error.message : 'Parse error';
    throw new Error(`Invalid payload: ${msg}`);
  }
}
