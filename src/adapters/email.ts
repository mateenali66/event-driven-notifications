import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';
import { NotificationPayload, EmailNotification, DeliveryResult } from '../types';

const ses = new SESClient({});

// Hardcoded for now - should come from env/config
const FROM_EMAIL = process.env.FROM_EMAIL || 'noreply@example.com';

export class EmailAdapter {
  async send(payload: NotificationPayload): Promise<DeliveryResult> {
    const notification = payload as EmailNotification;

    try {
      const command = new SendEmailCommand({
        Source: FROM_EMAIL,
        Destination: {
          ToAddresses: [notification.recipient],
        },
        Message: {
          Subject: {
            Data: notification.subject || 'Notification',
            Charset: 'UTF-8',
          },
          Body: {
            // Prefer HTML if available, fallback to text
            ...(notification.htmlBody
              ? {
                  Html: {
                    Data: notification.htmlBody,
                    Charset: 'UTF-8',
                  },
                }
              : {}),
            Text: {
              Data: notification.body,
              Charset: 'UTF-8',
            },
          },
        },
        ...(notification.replyTo
          ? { ReplyToAddresses: [notification.replyTo] }
          : {}),
      });

      const result = await ses.send(command);

      return {
        success: true,
        messageId: result.MessageId,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      // SES has specific error types we could handle differently
      // e.g., MessageRejected vs throttling vs config errors
      const errorMsg = error instanceof Error ? error.message : 'SES error';

      console.error(`Email delivery failed to ${notification.recipient}: ${errorMsg}`);

      return {
        success: false,
        error: errorMsg,
        timestamp: new Date().toISOString(),
      };
    }
  }
}
