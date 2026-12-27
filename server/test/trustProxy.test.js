import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';

const appModuleUrl = new URL('../src/app.js', import.meta.url).href;
const readTrustProxy = (nodeEnv) => {
  const output = execFileSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `const { default: app } = await import(${JSON.stringify(appModuleUrl)}); console.log(JSON.stringify(app.get('trust proxy')));`,
    ],
    {
      cwd: resolve(tmpdir()),
      env: {
        ...process.env,
        NODE_ENV: nodeEnv,
        DATABASE_URL: 'postgresql://test:test@127.0.0.1:5432/test',
        DATABASE_SSL: 'true',
        CLIENT_URL: 'https://app.maduraa.example',
        DOTENV_CONFIG_PATH: join(tmpdir(), 'missing-trust-proxy-test-env'),
        JWT_SECRET: String.fromCharCode(120).repeat(32),
      },
      encoding: 'utf8',
    },
  );
  return JSON.parse(output.trim());
};

test('trusts exactly one proxy in production and none in other environments', () => {
  assert.equal(readTrustProxy('production'), 1);
  assert.equal(readTrustProxy('test'), false);
  assert.equal(readTrustProxy('development'), false);
});
