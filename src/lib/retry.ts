/**
 * Retry utilities
 *
 * Exponential backoff with jitter - the classic approach for
 * handling transient failures without thundering herd problems
 */

export interface RetryConfig {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

const DEFAULT_CONFIG: RetryConfig = {
  maxAttempts: 3,
  baseDelayMs: 1000,
  maxDelayMs: 30000,
};

export function calculateBackoff(
  attemptNumber: number,
  config: RetryConfig = DEFAULT_CONFIG
): number {
  // Exponential: 1s, 2s, 4s, 8s, etc.
  const exponentialDelay = config.baseDelayMs * Math.pow(2, attemptNumber - 1);

  // Cap at max
  const cappedDelay = Math.min(exponentialDelay, config.maxDelayMs);

  // Add jitter (±25%) to prevent thundering herd
  const jitter = cappedDelay * 0.25 * (Math.random() * 2 - 1);

  return Math.round(cappedDelay + jitter);
}

export function shouldRetry(
  attemptNumber: number,
  error: Error,
  config: RetryConfig = DEFAULT_CONFIG
): boolean {
  // Max attempts exceeded
  if (attemptNumber >= config.maxAttempts) {
    return false;
  }

  // Don't retry on certain error types
  const noRetryErrors = [
    'ValidationError',
    'InvalidParameterException',
    'AccessDenied',
    'OptedOut',  // SMS opt-out
  ];

  if (noRetryErrors.some((e) => error.message.includes(e))) {
    return false;
  }

  return true;
}

// Simple sleep helper
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
