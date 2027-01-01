/**
 * Helper untuk response API yang konsisten
 */
import { isMonitoringEnabled, reportError } from './reportError.js';

export const successResponse = (res, message, data = null, statusCode = 200) => {
  const response = {
    status: 'success',
    message,
  };
  if (data !== null) {
    response.data = data;
  }
  return res.status(statusCode).json(response);
};

export const errorResponse = (res, message, statusCode = 500, cause = undefined) => {
  const send = (text) => res.status(statusCode).json({ status: 'error', message: text });
  if (statusCode < 500) return send(message);

  console.error('Request failed:', message);
  const safeMessage = 'Terjadi kesalahan pada server';
  if (!isMonitoringEnabled()) return send(safeMessage);
  return reportError(cause ?? new Error(message), res.req).then(() => send(safeMessage));
};

export const paginatedResponse = (res, message, data, page, limit, total) => {
  return res.status(200).json({
    status: 'success',
    message,
    data,
    pagination: {
      page: parseInt(page),
      limit: parseInt(limit),
      total,
      totalPages: Math.ceil(total / limit),
    },
  });
};
