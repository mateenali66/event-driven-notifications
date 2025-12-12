import { SQSEvent } from 'aws-lambda';

/**
 * DLQ Processor
 *
 * Messages end up here after failing 3 times. We should:
 * 1. Alert the team (slack/pagerduty)
 * 2. Log details for debugging
 * 3. Optionally store in a database for manual review
 *
 * In prod you'd probably want to integrate with your observability stack
 */

const SLACK_WEBHOOK_URL = process.env.SLACK_WEBHOOK_URL;

export const handler = async (event: SQSEvent): Promise<void> => {
  for (const record of event.Records) {
    const messageId = record.messageId;
    const receiveCount = record.attributes?.ApproximateReceiveCount || 'unknown';

    console.error('='.repeat(60));
    console.error(`[DLQ] Failed notification - MessageId: ${messageId}`);
    console.error(`[DLQ] Receive count: ${receiveCount}`);
    console.error(`[DLQ] Body: ${record.body}`);
    console.error('='.repeat(60));

    // Try to parse and get more context
    let notificationDetails = 'Unable to parse';
    try {
      const payload = JSON.parse(record.body);
      notificationDetails = `Channel: ${payload.channel}, Recipient: ${payload.recipient}, ID: ${payload.id}`;
    } catch {
      // payload was malformed, that's probably why it failed
      notificationDetails = 'Malformed payload';
    }

    // Send alert to Slack
    if (SLACK_WEBHOOK_URL && SLACK_WEBHOOK_URL !== 'placeholder') {
      await sendSlackAlert({
        messageId,
        receiveCount,
        details: notificationDetails,
        body: record.body,
      });
    }

    // TODO: store in DynamoDB for a dashboard
    // TODO: integrate with PagerDuty for critical alerts
  }
};

interface AlertPayload {
  messageId: string;
  receiveCount: string;
  details: string;
  body: string;
}

async function sendSlackAlert(payload: AlertPayload): Promise<void> {
  try {
    const response = await fetch(SLACK_WEBHOOK_URL!, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: ':warning: Notification Failed (DLQ)',
        blocks: [
          {
            type: 'header',
            text: {
              type: 'plain_text',
              text: ':warning: Notification Delivery Failed',
            },
          },
          {
            type: 'section',
            fields: [
              { type: 'mrkdwn', text: `*Message ID:*\n${payload.messageId}` },
              { type: 'mrkdwn', text: `*Attempts:*\n${payload.receiveCount}` },
            ],
          },
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*Details:*\n${payload.details}`,
            },
          },
          {
            type: 'context',
            elements: [
              {
                type: 'mrkdwn',
                text: `Timestamp: ${new Date().toISOString()}`,
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      console.error(`Slack alert failed: ${response.status}`);
    }
  } catch (error) {
    // Don't throw - alerting failure shouldn't fail the lambda
    console.error('Failed to send Slack alert:', error);
  }
}
