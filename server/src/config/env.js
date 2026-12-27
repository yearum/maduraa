import 'dotenv/config';

const nodeEnv = process.env.NODE_ENV;
if (!nodeEnv) {
  throw new Error('NODE_ENV harus ditetapkan secara eksplisit');
}

const required = ['DATABASE_URL', 'JWT_SECRET'];
const missing = required.filter((key) => !process.env[key]);

if (missing.length > 0) {
  throw new Error(`Konfigurasi backend belum lengkap: ${missing.join(', ')}`);
}

if (process.env.JWT_SECRET.length < 32) {
  throw new Error('JWT_SECRET harus memiliki minimal 32 karakter');
}

const suppliedClientUrl = process.env.CLIENT_URL?.trim();
if (nodeEnv === 'production' && !suppliedClientUrl) {
  throw new Error('CLIENT_URL wajib diisi di production');
}

const clientUrlValue = suppliedClientUrl || 'http://localhost:5173';
const clientOrigins = clientUrlValue.split(',').map((value) => {
  const origin = value.trim();
  if (!origin || origin.includes('*')) {
    throw new Error('CLIENT_URL harus berisi origin HTTP(S) yang valid tanpa wildcard');
  }

  let parsedOrigin;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    throw new Error('CLIENT_URL harus berisi origin HTTP(S) yang valid tanpa wildcard');
  }

  if (
    !['http:', 'https:'].includes(parsedOrigin.protocol) ||
    parsedOrigin.username ||
    parsedOrigin.password ||
    parsedOrigin.pathname !== '/' ||
    parsedOrigin.search ||
    parsedOrigin.hash
  ) {
    throw new Error('CLIENT_URL harus berisi origin HTTP(S) yang valid tanpa wildcard');
  }

  if (
    nodeEnv === 'production' &&
    (parsedOrigin.protocol !== 'https:' ||
      ['localhost', '127.0.0.1', '::1', '0.0.0.0'].includes(
        parsedOrigin.hostname.replace(/^\[|\]$/g, ''),
      ) ||
      parsedOrigin.hostname.replace(/^\[|\]$/g, '').endsWith('.localhost'))
  ) {
    throw new Error('CLIENT_URL production harus memakai HTTPS dan tidak boleh localhost');
  }

  return parsedOrigin.origin;
});

const port = Number(process.env.PORT || 5000);
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT harus berupa bilangan bulat antara 1 dan 65535');
}

const readPositiveInteger = (key, fallback) => {
  const value = process.env[key];
  if (value === undefined || value === '') return fallback;
  const parsedValue = Number(value);
  if (!Number.isSafeInteger(parsedValue) || parsedValue < 1) {
    throw new Error(`${key} harus berupa bilangan bulat positif`);
  }
  return parsedValue;
};

export const env = Object.freeze({
  port,
  jwtSecret: process.env.JWT_SECRET,
  databaseUrl: process.env.DATABASE_URL,
  databaseCa: process.env.DATABASE_CA,
  databaseSsl: process.env.DATABASE_SSL !== 'false',
  databasePoolMax: readPositiveInteger('DB_POOL_MAX', 10),
  databaseIdleTimeoutMillis: readPositiveInteger('DB_IDLE_TIMEOUT_MILLIS', 30000),
  databaseConnectionTimeoutMillis: readPositiveInteger('DB_CONNECTION_TIMEOUT_MILLIS', 5000),
  databaseStatementTimeout: readPositiveInteger('DB_STATEMENT_TIMEOUT', 15000),
  databaseQueryTimeout: readPositiveInteger('DB_QUERY_TIMEOUT', 20000),
  clientUrl: clientOrigins.join(','),
  nodeEnv,
  supabaseUrl: process.env.SUPABASE_URL,
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
  supabaseStorageBucket: process.env.SUPABASE_STORAGE_BUCKET || 'product-images',
});
