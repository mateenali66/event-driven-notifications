import { validateNotification, isValidNotification } from './validation';

describe('validateNotification', () => {
  it('should pass for valid email notification', () => {
    const result = validateNotification({
      id: 'test-001',
      channel: 'email',
      recipient: 'user@example.com',
      subject: 'Test',
      body: 'Hello world',
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
  });

  it('should pass for valid SMS notification', () => {
    const result = validateNotification({
      id: 'test-002',
      channel: 'sms',
      recipient: '+14155551234',
      body: 'Your code is 123456',
    });

    expect(result.valid).toBe(true);
  });

  it('should fail for missing required fields', () => {
    const result = validateNotification({
      channel: 'email',
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Missing or invalid id');
    expect(result.errors).toContain('Missing or invalid recipient');
    expect(result.errors).toContain('Missing or invalid body');
  });

  it('should fail for invalid channel', () => {
    const result = validateNotification({
      id: 'test-003',
      channel: 'carrier-pigeon',
      recipient: 'somewhere',
      body: 'Hello',
    });

    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('Invalid channel');
  });

  it('should fail for invalid email format', () => {
    const result = validateNotification({
      id: 'test-004',
      channel: 'email',
      recipient: 'not-an-email',
      subject: 'Test',
      body: 'Hello',
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Invalid email address format');
  });

  it('should fail for invalid phone number format', () => {
    const result = validateNotification({
      id: 'test-005',
      channel: 'sms',
      recipient: '555-1234',  // missing country code
      body: 'Hello',
    });

    expect(result.valid).toBe(false);
    expect(result.errors[0]).toContain('E.164 format');
  });

  it('should fail for email without subject', () => {
    const result = validateNotification({
      id: 'test-006',
      channel: 'email',
      recipient: 'user@example.com',
      body: 'Hello',
      // missing subject
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Email notifications require a subject');
  });

  it('should fail for webhook with invalid URL', () => {
    const result = validateNotification({
      id: 'test-007',
      channel: 'webhook',
      recipient: 'not-a-url',
      body: 'Hello',
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toContain('Invalid URL format');
  });
});

describe('isValidNotification', () => {
  it('should return true for valid payload', () => {
    const payload = {
      id: 'test-001',
      channel: 'email',
      recipient: 'user@example.com',
      subject: 'Test',
      body: 'Hello',
    };

    expect(isValidNotification(payload)).toBe(true);
  });

  it('should return false for invalid payload', () => {
    expect(isValidNotification({})).toBe(false);
    expect(isValidNotification(null)).toBe(false);
    expect(isValidNotification('string')).toBe(false);
  });
});
