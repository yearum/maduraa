import * as Sentry from '@sentry/node';

export const isMonitoringEnabled = () => Sentry.isEnabled();

// Flush diperlukan karena Vercel Function dapat dibekukan setelah respons dikirim.
export const reportError = async (error, req) => {
  if (!Sentry.isEnabled()) return;
  Sentry.captureException(error, {
    tags: {
      method: req?.method,
      route: req ? `${req.baseUrl}${req.route?.path ?? ''}` : undefined,
    },
  });
  await Sentry.flush(2000);
};
