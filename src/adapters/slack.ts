import { NotificationPayload, SlackNotification, DeliveryResult } from '../types';

/**
 * Slack Adapter
 *
 * Uses Slack's webhook API for sending messages.
 * The recipient field should be the webhook URL for the channel.
 *
 * For more advanced use cases (DMs, ephemeral messages, etc.),
 * you'd want to use the Slack Web API with a bot token instead.
 */

const SLACK_TIMEOUT_MS = 5000;

export class SlackAdapter {
  async send(payload: NotificationPayload): Promise<DeliveryResult> {
    const notification = payload as SlackNotification;

    // Validate it looks like a Slack webhook URL
    if (!notification.recipient.includes('hooks.slack.com')) {
      return {
        success: false,
        error: 'Invalid Slack webhook URL',
        timestamp: new Date().toISOString(),
      };
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), SLACK_TIMEOUT_MS);

      // Build the Slack message
      // If blocks are provided, use those (more formatting options)
      // Otherwise, just send plain text
      const slackPayload = notification.blocks
        ? { blocks: notification.blocks, text: notification.body }
        : { text: notification.body };

      const response = await fetch(notification.recipient, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(slackPayload),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      // Slack webhooks return 'ok' on success, not JSON
      const responseText = await response.text();

      if (response.ok && responseText === 'ok') {
        return {
          success: true,
          messageId: notification.id,
          timestamp: new Date().toISOString(),
        };
      }

      return {
        success: false,
        error: `Slack error: ${responseText}`,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      let errorMsg = 'Slack webhook failed';

      if (error instanceof Error) {
        errorMsg = error.name === 'AbortError'
          ? `Slack timeout after ${SLACK_TIMEOUT_MS}ms`
          : error.message;
      }

      console.error(`Slack delivery failed: ${errorMsg}`);

      return {
        success: false,
        error: errorMsg,
        timestamp: new Date().toISOString(),
      };
    }
  }
}
