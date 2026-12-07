/**
 * Sentry configuration for the Sparkpretty Closet backend.
 * Initializes Sentry only when a DSN is provided (production/staging).
 */
import * as Sentry from '@sentry/node';

export const initSentry = () => {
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
    beforeSend(event, hint) {
      // Filter out noise / non-operational errors in production
      if (process.env.NODE_ENV === 'production') {
        // Skip 4xx client errors (not server bugs)
        if (event.request && event.request.method) {
          // Handled by Express error handler — still useful to track but lower priority
        }
      }
      return event;
    },
    ignoreErrors: [
      // Non-operational noise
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

export const sentryRequestHandler = Sentry.Handlers.requestHandler();
export const sentryErrorHandler = Sentry.Handlers.errorHandler();

export const captureException = (err, context) => Sentry.captureException(err, context);
export const captureMessage = (msg, level) => Sentry.captureMessage(msg, level);
export const setUser = (user) => Sentry.setUser(user);
export const setTag = (key, value) => Sentry.setTag(key, value);
export const setContext = (key, value) => Sentry.setContext(key, value);
