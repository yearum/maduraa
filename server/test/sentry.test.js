import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import test from 'node:test';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { scrubEvent, scrubText } from '../src/utils/sentryScrubber.js';

test('scrubText menyamarkan connection string, JWT, dan email', () => {
  const output = scrubText('postgresql://u:p@host/db eyJa.eyJb.c owner@toko.test password=abc');
  for (const secret of ['u:p@host', 'eyJa', 'owner@toko.test', 'abc']) {
    assert.equal(output.includes(secret), false);
  }
});

test('scrubEvent membuang header, body, query, dan identitas pengguna', () => {
  const event = scrubEvent({
    user: { email: 'a@b.co' },
    request: { url: 'https://x.test/a?token=1', headers: {}, data: {}, query_string: 'token=1' },
  });
  assert.deepEqual(event, { request: { url: 'https://x.test/a' } });
});

test('galat 500 terkirim ke DSN beserta stack trace tanpa data rahasia', async () => {
  const received = [];
  const collector = createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      received.push(
        (req.headers['content-encoding'] === 'gzip' ? gunzipSync(body) : body).toString(),
      );
      res.end('{}');
    });
  });
  await new Promise((resolve) => collector.listen(0, '127.0.0.1', resolve));

  const child = spawn(
    process.execPath,
    [fileURLToPath(new URL('../scripts/sentryTest.js', import.meta.url))],
    {
      env: {
        ...process.env,
        NODE_ENV: 'test',
        SENTRY_DSN: `http://public@127.0.0.1:${collector.address().port}/1`,
        DATABASE_URL: 'postgresql://test:test@127.0.0.1:5432/test',
        JWT_SECRET: 'x'.repeat(32),
        CLIENT_URL: 'http://localhost:5173',
      },
    },
  );
  const exitCode = await new Promise((resolve) => child.on('close', resolve));
  collector.close();

  const payload = received.join('\n');
  assert.equal(exitCode, 0);
  assert.match(payload, /Uji terkendali T71/);
  assert.match(payload, /categoryController\.js/);
  assert.doesNotMatch(payload, /Bearer eyJ|test:test@|x{32}/);
  if (process.env.SENTRY_DUMP) console.log(payload);
});
