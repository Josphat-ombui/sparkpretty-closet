import { Component, errorBoundary } from '@sentry/react';

export class ReactErrorBoundary extends Component {
  componentDidCatch(error, errorInfo) {
    // Log to Sentry with additional context
    Sentry.captureException(error, {
      contexts: {
        react: {
          componentStack: errorInfo.componentStack,
          errorBoundary: true,
        },
      },
    });
  }

  render() {
    return this.props.children;
  }
}

export const withSentryErrorBoundary = errorBoundary(React);
