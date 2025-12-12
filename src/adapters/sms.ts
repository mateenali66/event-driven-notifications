import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';
import { NotificationPayload, SmsNotification, DeliveryResult } from '../types';

// Using SNS for SMS - it's simpler than Twilio for basic use cases
// Switch to Twilio if you need delivery receipts, MMS, or international coverage
const sns = new SNSClient({});

export class SmsAdapter {
  async send(payload: NotificationPayload): Promise<DeliveryResult> {
    const notification = payload as SmsNotification;

    // Basic phone number validation
    // E.164 format: +[country code][number], e.g., +14155551234
    if (!notification.recipient.match(/^\+[1-9]\d{1,14}$/)) {
      return {
        success: false,
        error: `Invalid phone number format: ${notification.recipient}. Expected E.164 format.`,
        timestamp: new Date().toISOString(),
      };
    }

    try {
      const command = new PublishCommand({
        PhoneNumber: notification.recipient,
        Message: notification.body,
        MessageAttributes: {
          // SMS type: Transactional = higher delivery priority, costs more
          // Promotional = lower priority, cheaper
          'AWS.SNS.SMS.SMSType': {
            DataType: 'String',
            StringValue: 'Transactional',
          },
        },
      });

      const result = await sns.send(command);

      return {
        success: true,
        messageId: result.MessageId,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'SNS SMS error';

      // Check for specific SNS errors
      // OptedOut means the user unsubscribed - don't retry
      if (errorMsg.includes('OptedOut')) {
        console.warn(`SMS recipient opted out: ${notification.recipient}`);
      }

      console.error(`SMS delivery failed to ${notification.recipient}: ${errorMsg}`);

      return {
        success: false,
        error: errorMsg,
        timestamp: new Date().toISOString(),
      };
    }
  }
}
