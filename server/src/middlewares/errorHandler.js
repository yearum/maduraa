import { reportError } from '../utils/reportError.js';

/**
 * Global error handler middleware
 * Tangkap semua error yang tidak ter-handle di controller
 */
const errorHandler = async (err, req, res, _next) => {
  console.error('❌ Unhandled Error:', err.stack || err.message);

  const statusCode = err.statusCode || err.status || 500;
  const message = statusCode >= 500 ? 'Terjadi kesalahan pada server' : err.message;

  if (statusCode >= 500) await reportError(err, req);

  res.status(statusCode).json({
    status: 'error',
    message,
  });
};

export default errorHandler;
