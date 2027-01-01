// Harus menjadi import PERTAMA pada app.js dan server.js.
import 'dotenv/config';
import * as Sentry from '@sentry/node';
import { scrubEvent } from './utils/sentryScrubber.js';

const dsn = process.env.SENTRY_DSN?.trim();

// Tanpa SENTRY_DSN (lokal atau CI), SDK tidak diaktifkan.
if (dsn) {
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV,
    release: process.env.VERCEL_GIT_COMMIT_SHA,
    tracesSampleRate: 0,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      databaseQueryData: false,
      stackFrameVariables: false,
    },
    beforeSend: scrubEvent,
    // Log console dapat memuat detail database, sehingga tidak dikirim.
    beforeBreadcrumb: (breadcrumb) => (breadcrumb.category === 'console' ? null : breadcrumb),
  });
}
