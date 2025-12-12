import { NotificationPayload, NotificationChannel } from '../types';

const VALID_CHANNELS: NotificationChannel[] = ['email', 'sms', 'webhook', 'slack'];

// Basic email regex - not perfect but catches most issues
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// E.164 phone number format
const PHONE_REGEX = /^\+[1-9]\d{1,14}$/;

// HTTP(S) URL
const URL_REGEX = /^https?:\/\/.+/;

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateNotification(payload: unknown): ValidationResult {
  const errors: string[] = [];

  if (!payload || typeof payload !== 'object') {
    return { valid: false, errors: ['Payload must be an object'] };
  }

  const p = payload as Record<string, unknown>;

  // Required fields
  if (!p.id || typeof p.id !== 'string') {
    errors.push('Missing or invalid id');
  }

  if (!p.channel || !VALID_CHANNELS.includes(p.channel as NotificationChannel)) {
    errors.push(`Invalid channel. Must be one of: ${VALID_CHANNELS.join(', ')}`);
  }

  if (!p.recipient || typeof p.recipient !== 'string') {
    errors.push('Missing or invalid recipient');
  }

  if (!p.body || typeof p.body !== 'string') {
    errors.push('Missing or invalid body');
  }

  // Channel-specific validation
  if (p.channel && p.recipient) {
    switch (p.channel) {
      case 'email':
        if (!EMAIL_REGEX.test(p.recipient as string)) {
          errors.push('Invalid email address format');
        }
        if (!p.subject) {
          errors.push('Email notifications require a subject');
        }
        break;

      case 'sms':
        if (!PHONE_REGEX.test(p.recipient as string)) {
          errors.push('Invalid phone number. Use E.164 format (e.g., +14155551234)');
        }
        break;

      case 'webhook':
      case 'slack':
        if (!URL_REGEX.test(p.recipient as string)) {
          errors.push('Invalid URL format');
        }
        break;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

// Type guard - use after validation to get typed payload
export function isValidNotification(payload: unknown): payload is NotificationPayload {
  return validateNotification(payload).valid;
}
