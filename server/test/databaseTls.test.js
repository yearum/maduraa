import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';

process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.JWT_SECRET ??= 'database-tls-test-secret-at-least-32-characters';
if (!process.env.NODE_ENV) process.env.NODE_ENV = 'test';
for (const key of [
  'DB_POOL_MAX',
  'DB_IDLE_TIMEOUT_MILLIS',
  'DB_CONNECTION_TIMEOUT_MILLIS',
  'DB_STATEMENT_TIMEOUT',
  'DB_QUERY_TIMEOUT',
]) {
  delete process.env[key];
}

const { default: pool, resolveDatabaseSsl } = await import('../src/config/db.js');

test('rejects production configuration when database TLS is disabled without exposing connection details', () => {
  const connectionString = 'postgresql://private-user:private-password@db.example.test/private-db';
  let thrown;

  try {
    resolveDatabaseSsl({ databaseSsl: false, databaseCa: undefined, nodeEnv: 'production' });
  } catch (error) {
    thrown = error;
  }

  assert.ok(thrown instanceof Error);
  assert.match(thrown.message, /TLS with certificate verification is required/);
  assert.equal(thrown.message.includes(connectionString), false);
  assert.equal(thrown.message.includes('private-password'), false);
});

test('requires certificate verification for production TLS', () => {
  assert.deepEqual(resolveDatabaseSsl({ databaseSsl: true, nodeEnv: 'production' }), {
    rejectUnauthorized: true,
  });
});

test('includes the configured CA for production TLS', () => {
  const ca = 'test-certificate-authority';
  assert.deepEqual(resolveDatabaseSsl({ databaseSsl: true, databaseCa: ca, nodeEnv: 'production' }), {
    rejectUnauthorized: true,
    ca,
  });
});

test('keeps relaxed certificate verification in development', () => {
  assert.deepEqual(resolveDatabaseSsl({ databaseSsl: true, nodeEnv: 'development' }), {
    rejectUnauthorized: false,
  });
});

test('returns false when database TLS is disabled outside production', () => {
  assert.equal(resolveDatabaseSsl({ databaseSsl: false, nodeEnv: 'development' }), false);
});

test('uses safe PostgreSQL pool defaults', () => {
  assert.deepEqual(
    Object.fromEntries(
      ['max', 'idleTimeoutMillis', 'connectionTimeoutMillis', 'statement_timeout', 'query_timeout'].map(
        (key) => [key, pool.options[key]],
      ),
    ),
    {
      max: 10,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
      statement_timeout: 15000,
      query_timeout: 20000,
    },
  );
});

test('applies PostgreSQL pool timeout overrides from environment', async () => {
  const dbModuleUrl = new URL('../src/config/db.js', import.meta.url).href;
  const child = spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `const { default: pool } = await import(${JSON.stringify(dbModuleUrl)}); console.log(JSON.stringify(Object.fromEntries(['max','idleTimeoutMillis','connectionTimeoutMillis','statement_timeout','query_timeout'].map(key => [key, pool.options[key]])))); await pool.end();`,
    ],
    {
      cwd: resolve(tmpdir()),
      env: {
        ...process.env,
        NODE_ENV: 'test',
        DATABASE_URL: 'postgresql://test:test@127.0.0.1:5432/test',
        JWT_SECRET: 'database-pool-test-secret-at-least-32-characters',
        CLIENT_URL: 'https://app.maduraa.example',
        DB_POOL_MAX: '15',
        DB_IDLE_TIMEOUT_MILLIS: '1000',
        DB_CONNECTION_TIMEOUT_MILLIS: '2000',
        DB_STATEMENT_TIMEOUT: '3000',
        DB_QUERY_TIMEOUT: '4000',
        DOTENV_CONFIG_PATH: join(tmpdir(), 'missing-pool-test-env'),
      },
      encoding: 'utf8',
    },
  );

  assert.equal(child.status, 0, child.stderr);
  assert.deepEqual(JSON.parse(child.stdout.trim()), {
    max: 15,
    idleTimeoutMillis: 1000,
    connectionTimeoutMillis: 2000,
    statement_timeout: 3000,
    query_timeout: 4000,
  });
});

test('fails startup with a clear error when NODE_ENV is unset', () => {
  const envModuleUrl = new URL('../src/config/env.js', import.meta.url).href;
  const childEnv = {
    ...process.env,
    DATABASE_URL: 'postgresql://test:test@127.0.0.1:5432/test',
    JWT_SECRET: 'database-tls-test-secret-at-least-32-characters',
    DOTENV_CONFIG_PATH: join(tmpdir(), 'missing-codex-test-env'),
  };
  delete childEnv.NODE_ENV;

  const child = spawnSync(
    process.execPath,
    ['--input-type=module', '-e', `await import(${JSON.stringify(envModuleUrl)})`],
    { cwd: resolve(tmpdir()), env: childEnv, encoding: 'utf8' },
  );

  assert.notEqual(child.status, 0);
  assert.match(child.stderr, /NODE_ENV harus ditetapkan secara eksplisit/);
  assert.equal(child.stderr.includes(childEnv.DATABASE_URL), false);
});
