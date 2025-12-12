/**
 * Core notification types
 *
 * Kept these pretty simple for now - we can always extend later
 * if we need things like priority levels or scheduling
 */

export type NotificationChannel = 'email' | 'sms' | 'webhook' | 'slack';

export interface NotificationPayload {
  id: string;
  channel: NotificationChannel;
  recipient: string;
  subject?: string;  // mainly for email
  body: string;
  metadata?: Record<string, string>;

  // tracking
  createdAt: string;
  attemptCount?: number;
  lastAttemptAt?: string;
}

export interface EmailNotification extends NotificationPayload {
  channel: 'email';
  recipient: string;  // email address
  subject: string;
  htmlBody?: string;
  replyTo?: string;
}

export interface SmsNotification extends NotificationPayload {
  channel: 'sms';
  recipient: string;  // phone number in E.164 format
}

export interface WebhookNotification extends NotificationPayload {
  channel: 'webhook';
  recipient: string;  // webhook URL
  headers?: Record<string, string>;
  httpMethod?: 'POST' | 'PUT';
}

export interface SlackNotification extends NotificationPayload {
  channel: 'slack';
  recipient: string;  // slack channel or user ID
  blocks?: unknown[];  // slack block kit - too lazy to type this properly
}

// Result from adapter
export interface DeliveryResult {
  success: boolean;
  messageId?: string;
  error?: string;
  timestamp: string;
}

// What we store in DynamoDB for tracking (if we add it later)
export interface NotificationRecord extends NotificationPayload {
  status: 'pending' | 'delivered' | 'failed' | 'dlq';
  deliveryResult?: DeliveryResult;
  dlqReason?: string;
}
