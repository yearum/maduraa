import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';

/**
 * T4-B09 - Pembatasan laju login (boundary case).
 *
 * Berkas ini sengaja dipisah dari authEndpoints.t4.test.js karena penghitung rate limit
 * disimpan di memori proses. node --test menjalankan tiap berkas pada proses terpisah,
 * sehingga hitungan percobaan gagal selalu dimulai dari nol.
 *
 * Aturan yang diuji (server/src/middlewares/loginRateLimit.js):
 * maksimal 10 percobaan login gagal per 15 menit per alamat IP.
 * Percobaan ke-1 sampai ke-10 -> 401, percobaan ke-11 -> 429.
 */

process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.JWT_SECRET ??= 't4-ratelimit-secret-that-is-at-least-32-characters';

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
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await pool.end();
});

describe('T4-B09 pembatasan laju login (boundary case)', () => {
  it('mengizinkan 10 percobaan gagal (401) lalu memblokir percobaan ke-11 dengan HTTP 429', async (t) => {
    t.mock.method(pool, 'query', async () => ({ rowCount: 0, rows: [] }));

    const attempt = () =>
      fetch(`${baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'pelaku@toko.test', password: 'tebakan-sandi' }),
      });

    for (let i = 1; i <= 10; i += 1) {
      const response = await attempt();
      assert.equal(response.status, 401, `percobaan ke-${i} masih harus diproses (401)`);
    }

    const blocked = await attempt();
    const body = await blocked.json();
    assert.equal(blocked.status, 429);
    assert.equal(body.status, 'error');
    assert.equal(body.token, undefined);
  });
});
