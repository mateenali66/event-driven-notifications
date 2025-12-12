import { NotificationPayload, WebhookNotification, DeliveryResult } from '../types';

// Timeout for webhook calls - don't want to hang forever
const WEBHOOK_TIMEOUT_MS = 10000;

export class WebhookAdapter {
  async send(payload: NotificationPayload): Promise<DeliveryResult> {
    const notification = payload as WebhookNotification;

    // Validate URL - basic check
    let url: URL;
    try {
      url = new URL(notification.recipient);
      if (!['http:', 'https:'].includes(url.protocol)) {
        throw new Error('Invalid protocol');
      }
    } catch {
      return {
        success: false,
        error: `Invalid webhook URL: ${notification.recipient}`,
        timestamp: new Date().toISOString(),
      };
    }

    // Block internal/private IPs (SSRF protection)
    // This is a basic check - in prod you'd want more thorough validation
    const hostname = url.hostname.toLowerCase();
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname.startsWith('192.168.') ||
      hostname.startsWith('10.') ||
      hostname.endsWith('.internal')
    ) {
      return {
        success: false,
        error: 'Webhook to internal addresses not allowed',
        timestamp: new Date().toISOString(),
      };
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), WEBHOOK_TIMEOUT_MS);

      const response = await fetch(notification.recipient, {
        method: notification.httpMethod || 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'NotificationService/1.0',
          'X-Notification-ID': notification.id,
          ...notification.headers,
        },
        body: JSON.stringify({
          id: notification.id,
          body: notification.body,
          subject: notification.subject,
          metadata: notification.metadata,
          timestamp: new Date().toISOString(),
        }),
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      // 2xx = success, anything else is a failure
      if (response.ok) {
        return {
          success: true,
          messageId: notification.id,
          timestamp: new Date().toISOString(),
        };
      }

      // Non-2xx response
      const responseText = await response.text().catch(() => 'no body');
      return {
        success: false,
        error: `HTTP ${response.status}: ${responseText.slice(0, 200)}`,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      let errorMsg = 'Webhook request failed';

      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          errorMsg = `Webhook timeout after ${WEBHOOK_TIMEOUT_MS}ms`;
        } else {
          errorMsg = error.message;
        }
      }

      console.error(`Webhook delivery failed to ${notification.recipient}: ${errorMsg}`);

      return {
        success: false,
        error: errorMsg,
        timestamp: new Date().toISOString(),
      };
    }
  }
}
