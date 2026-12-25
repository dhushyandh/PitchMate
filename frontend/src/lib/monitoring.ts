import * as Sentry from '@sentry/react-native';
import * as Updates from 'expo-updates';
import { recoveryBuild } from './build-mode';
import { reduceCrash } from './diagnostics';

const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();
export const reportingEnabled = Boolean(
  !__DEV__ && !recoveryBuild && dsn && /^https:\/\/[a-zA-Z0-9]+@[^/]+\/\d+$/.test(dsn),
);
if (reportingEnabled) {
  Sentry.init({
    dsn,
    environment: Updates.channel || 'standalone',
    sendDefaultPii: false,
    maxBreadcrumbs: 0,
    attachScreenshot: false,
    attachViewHierarchy: false,
    enableAutoSessionTracking: false,
    tracesSampleRate: 0,
    beforeSend(event) {
      const source = event.tags?.source;
      if (!reduceCrash(event)) return null;
      event.tags = { update: Updates.updateId ?? 'embedded' };
      if (source === 'render' || source === 'storage' || source === 'sync') event.tags.source = source;
      return event;
    },
  });
}
export function captureFailure(error: unknown, area: 'render' | 'storage' | 'sync') {
  if (!reportingEnabled) return;
  Sentry.withScope((scope) => {
    scope.setTag('source', area);
    Sentry.captureException(error);
  });
}
