/**
 * Sentry configuration for the Sparkpretty Closet backend.
 * Initializes only when a DSN is provided (production/staging).
 */
import * as Sentry from '@sentry/node';

export const initSentry = (): void => {
  const dsn = process.env.SENTRY_DSN;
  const environment = process.env.NODE_ENV || 'development';

  if (!dsn) {
    console.log('[Sentry] DSN not configured — error tracking disabled.');
    return;
  }

  Sentry.init({
    dsn,
    environment,
    release: process.env.SENTRY_RELEASE || 'sparkpretty-backend@1.0.0',
    tracesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 0.0,
    profilesSampleRate: process.env.NODE_ENV === 'production' ? 0.1 : 0.0,
    beforeSend(event) {
      return event;
    },
    ignoreErrors: [
      'Non-Error promise rejection captured',
      'ChunkLoadError',
      'Loading chunk failed',
      'network request failed',
      'Failed to fetch',
    ],
    ignoreTransactions: ['Health check'],
  });

  console.log(`[Sentry] Error tracking initialized (environment: ${environment})`);
};

export const captureException = (err: Error, context?: Record<string, unknown>): string | undefined =>
  Sentry.captureException(err, context);
export const captureMessage = (
  msg: string,
  level?: 'fatal' | 'error' | 'warning' | 'info' | 'debug',
): string | undefined => Sentry.captureMessage(msg, level);
export const setUser = (user: { id: string; email?: string; role?: string }): void =>
  Sentry.setUser(user);
export const setTag = (key: string, value: string): void => Sentry.setTag(key, value);
export const setContext = (key: string, value: Record<string, unknown>): void =>
  Sentry.setContext(key, value);
