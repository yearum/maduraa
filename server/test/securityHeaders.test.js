import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

process.env.NODE_ENV ??= 'test';
process.env.CLIENT_URL ??= 'https://app.maduraa.example';
process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.JWT_SECRET ??= 'security-headers-test-secret-at-least-32-characters';

const [{ default: app }, { default: pool }] = await Promise.all([
  import('../src/app.js'),
  import('../src/config/db.js'),
]);

let server;
let baseUrl;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await pool.end();
});

describe('security headers', () => {
  it('returns Helmet security headers on a database-independent endpoint', async () => {
    const response = await fetch(`${baseUrl}/missing-endpoint`);

    assert.equal(response.status, 404);
    assert.equal(response.headers.has('x-powered-by'), false);
    assert.match(response.headers.get('strict-transport-security'), /max-age=/i);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.ok(response.headers.get('x-frame-options'));
    assert.ok(response.headers.get('content-security-policy'));
    assert.ok(response.headers.get('referrer-policy'));
  });
});
