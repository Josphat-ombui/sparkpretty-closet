/**
 * Sentry configuration for the Sparkpretty Closet frontend (browser).
 * Initializes only when a DSN is provided (production/staging).
 */
import * as Sentry from '@sentry/react';

export const initSentry = () => {
  const dsn = import.meta.env.VITE_SENTRY_DSN;
  const environment = import.meta.env.VITE_APP_ENV || 'development';
  const release = import.meta.env.VITE_SENTRY_RELEASE || 'sparkpretty-frontend@1.0.0';

  if (!dsn) {
    console.log('[Sentry] DSN not configured — frontend error tracking disabled.');
    return;
  }

  Sentry.init({
    dsn,
    environment,
    release,
    tracePropagationTargets: ['localhost', /^https:\/\/sparkpretty\./],
    tracesSampleRate: environment === 'production' ? 0.1 : 0.0,
    replaysSessionSampleRate: 0.1,
    replaysOnErrorSampleRate: 1.0,
    beforeSend(event) {
      // Filter out noise
      if (event.exception) {
        const ignoreMessages = [
          'Non-Error promise rejection captured',
          'ChunkLoadError',
          'Loading chunk failed',
          'network request failed',
          'Failed to fetch',
        ];
        if (ignoreMessages.some((msg) => String(event.exception.values?.[0]?.value).includes(msg))) {
          return null;
        }
      }
      return event;
    },
    ignoreErrors: [
      'Non-Error promise rejection captured',
      'ChunkLoadError',
      'Loading chunk failed',
      'network request failed',
      'Failed to fetch',
    ],
  });

  console.log(`[Sentry] Frontend error tracking initialized (environment: ${environment})`);
};

export const captureException = (err, context) => Sentry.captureException(err, context);
export const captureMessage = (msg, level) => Sentry.captureMessage(msg, level);
export const setUser = (user) => Sentry.setUser(user);
export const setTag = (key, value) => Sentry.setTag(key, value);
export const setContext = (key, value) => Sentry.setContext(key, value);
