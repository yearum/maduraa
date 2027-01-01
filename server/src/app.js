import './instrument.js';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import pool from './config/db.js';

import authRoutes from './routes/authRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import productRoutes from './routes/productRoutes.js';
import transactionRoutes from './routes/transactionRoutes.js';
import dashboardRoutes from './routes/dashboardRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import profileRoutes from './routes/profileRoutes.js';
import errorHandler from './middlewares/errorHandler.js';
import { reportError } from './utils/reportError.js';

const PROFILE_ROUTE_PREFIX = '/api/v1/profile';

const app = express();
const allowedOrigins = new Set(
  env.clientUrl
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);

app.use(helmet());
app.set('trust proxy', env.nodeEnv === 'production' ? 1 : false);
app.use(express.json({ limit: '1mb' }));
app.use(
  cors({
    origin(origin, callback) {
      callback(null, Boolean(origin && allowedOrigins.has(origin)));
    },
    credentials: true,
    allowedHeaders: ['Authorization', 'Content-Type'],
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  }),
);

app.get('/api/v1/health', async (_req, res) => {
  let timeoutId;
  try {
    await Promise.race([
      pool.query('SELECT 1'),
      new Promise((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error('Health check database timeout')), 3000);
      }),
    ]);
    return res.json({ status: 'ok', db: 'up', timestamp: new Date().toISOString() });
  } catch (error) {
    console.error('Health check database query failed:', error);
    await reportError(error, _req);
    return res
      .status(503)
      .json({ status: 'error', db: 'down', timestamp: new Date().toISOString() });
  } finally {
    clearTimeout(timeoutId);
  }
});

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/categories', categoryRoutes);
app.use('/api/v1/products', productRoutes);
app.use('/api/v1/transactions', transactionRoutes);
app.use('/api/v1/dashboard', dashboardRoutes);
app.use('/api/v1/reports', reportRoutes);
app.use(PROFILE_ROUTE_PREFIX, profileRoutes);

app.use((_req, res) => {
  res.status(404).json({
    status: 'error',
    message: 'Endpoint tidak ditemukan',
  });
});

app.use(errorHandler);

export default app;
