import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';
import jwt from 'jsonwebtoken';

/**
 * Tugas 4 (T4) - Pengujian endpoint autentikasi (Peran 2: Backend & Database Engineer).
 *
 * Seluruh skenario memakai server Express asli (app.listen) dan request HTTP asli (fetch).
 * Hanya lapisan database (pool.query) yang di-mock sehingga uji dapat berjalan tanpa
 * koneksi Supabase, termasuk di GitHub Actions. Hashing bcrypt dan penandatanganan JWT
 * tidak di-mock.
 *
 * Pemetaan ID uji ke docs/test-matrix.md dan laporan T41:
 *   T4-B01 login berhasil          -> 200 + token JWT HS256
 *   T4-B02 password salah          -> 401
 *   T4-B03 email tidak terdaftar   -> 401 (pesan sama dengan T4-B02)
 *   T4-B04 payload tidak valid     -> 400
 *   T4-B05 batas panjang password  -> 72 byte diproses, 73 byte ditolak 400
 *   T4-B06 akses tanpa/dengan token-> 401 / 200
 *   T4-B07 registrasi publik       -> 404 (endpoint sengaja dihapus, login-only)
 *   T4-B08 logout mencabut token   -> 200, lalu token yang sama ditolak 401
 */

process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.JWT_SECRET ??= 't4-auth-test-secret-that-is-at-least-32-characters';

const [{ default: app }, { default: pool }, { hashPassword }, { default: loginRateLimit }] =
  await Promise.all([
    import('../src/app.js'),
    import('../src/config/db.js'),
    import('../src/utils/authSecurity.js'),
    import('../src/middlewares/loginRateLimit.js'),
  ]);

const OWNER_PASSWORD = 'PasswordOwner#2026';
const OWNER = {
  id: 'a3bb189e-8bf9-3888-9912-ace4e6543002',
  name: 'Owner Toko',
  email: 'owner@toko.test',
  role: 'owner',
};

let server;
let baseUrl;
let ownerHash;
let revokedJtis;
let insertedRevocations;

before(async () => {
  ownerHash = await hashPassword(OWNER_PASSWORD);
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
});

beforeEach((t) => {
  // Penghitung rate limit bersifat per proses; reset agar tiap skenario independen.
  // Perilaku batas 10 percobaan diuji terpisah pada loginRateLimit.t4.test.js.
  loginRateLimit.resetKey('127.0.0.1');
  loginRateLimit.resetKey('::ffff:127.0.0.1');

  revokedJtis = new Set();
  insertedRevocations = 0;

  t.mock.method(pool, 'query', async (query, values = []) => {
    const sql = String(query);
    if (sql.includes('FROM profiles')) {
      return values[0] === OWNER.email
        ? { rowCount: 1, rows: [{ ...OWNER, password: ownerHash }] }
        : { rowCount: 0, rows: [] };
    }
    if (sql.includes('FROM revoked_tokens')) {
      const revoked = revokedJtis.has(values[0]);
      return { rowCount: revoked ? 1 : 0, rows: revoked ? [{}] : [] };
    }
    if (sql.includes('INSERT INTO revoked_tokens')) {
      revokedJtis.add(values[0]);
      insertedRevocations += 1;
      return { rowCount: 1, rows: [] };
    }
    if (sql.includes('DELETE FROM revoked_tokens')) {
      return { rowCount: 0, rows: [] };
    }
    throw new Error(`Query tidak terduga pada uji T4: ${sql}`);
  });
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await pool.end();
});

const post = (path, body, headers = {}) =>
  fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

const login = (email, password) => post('/auth/login', { email, password });

describe('T4-B01 login berhasil (positive case)', () => {
  it('mengembalikan HTTP 200, token JWT HS256 24 jam, dan profil tanpa password', async () => {
    const response = await login(OWNER.email, OWNER_PASSWORD);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.status, 'success');
    assert.equal(typeof body.token, 'string');

    const { header, payload } = jwt.decode(body.token, { complete: true });
    assert.equal(header.alg, 'HS256');
    assert.equal(payload.id, OWNER.id);
    assert.equal(payload.role, 'owner');
    assert.equal(typeof payload.jti, 'string');
    assert.equal(payload.exp - payload.iat, 24 * 60 * 60);
    assert.doesNotThrow(() =>
      jwt.verify(body.token, process.env.JWT_SECRET, { algorithms: ['HS256'] }),
    );

    assert.deepEqual(body.user, {
      id: OWNER.id,
      name: OWNER.name,
      email: OWNER.email,
      role: OWNER.role,
    });
    assert.equal(JSON.stringify(body).includes('password'), false);
    assert.equal(JSON.stringify(body).includes(ownerHash), false);
  });

  it('menerima email dengan huruf kapital dan spasi di tepi (normalisasi input)', async () => {
    const response = await login(`  ${OWNER.email.toUpperCase()}  `, OWNER_PASSWORD);
    assert.equal(response.status, 200);
  });
});

describe('T4-B02 dan T4-B03 kredensial salah (negative case)', () => {
  it('T4-B02 menolak password salah dengan HTTP 401 dan tanpa token', async () => {
    const response = await login(OWNER.email, 'password-yang-salah');
    const body = await response.json();

    assert.equal(response.status, 401);
    assert.equal(body.status, 'error');
    assert.equal(body.token, undefined);
  });

  it('T4-B03 menolak email tidak terdaftar dengan pesan yang sama seperti password salah', async () => {
    const wrongPassword = await (await login(OWNER.email, 'password-yang-salah')).json();
    const response = await login('tidak.ada@toko.test', OWNER_PASSWORD);
    const body = await response.json();

    assert.equal(response.status, 401);
    assert.equal(body.message, wrongPassword.message);
  });
});

describe('T4-B04 payload tidak valid (negative case)', () => {
  it('menolak body kosong, email tanpa format valid, dan password kosong dengan HTTP 400', async () => {
    const cases = [
      {},
      { email: OWNER.email },
      { password: OWNER_PASSWORD },
      { email: 'bukan-email', password: OWNER_PASSWORD },
      { email: OWNER.email, password: '' },
      { email: 12345, password: OWNER_PASSWORD },
    ];

    for (const payload of cases) {
      const response = await post('/auth/login', payload);
      assert.equal(response.status, 400, `payload ${JSON.stringify(payload)} harus ditolak`);
      assert.equal((await response.json()).token, undefined);
    }
  });
});

describe('T4-B05 batas panjang password (boundary case)', () => {
  it('memproses password tepat 72 byte tetapi menolak 73 byte dengan HTTP 400', async () => {
    const atLimit = await login(OWNER.email, 'a'.repeat(72));
    assert.equal(
      atLimit.status,
      401,
      '72 byte lolos validasi lalu gagal karena bukan password akun',
    );

    const overLimit = await login(OWNER.email, 'a'.repeat(73));
    assert.equal(overLimit.status, 400);
  });
});

describe('T4-B06 akses endpoint terproteksi', () => {
  it('menolak GET /auth/me tanpa token dan dengan token palsu (HTTP 401)', async () => {
    const withoutToken = await fetch(`${baseUrl}/auth/me`);
    assert.equal(withoutToken.status, 401);

    const forged = jwt.sign(
      { id: OWNER.id, role: 'owner' },
      'kunci-rahasia-palsu-yang-panjang-sekali-123',
      {
        algorithm: 'HS256',
        expiresIn: '1h',
        jwtid: 'forged-token',
      },
    );
    const withForged = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${forged}` },
    });
    assert.equal(withForged.status, 401);
  });

  it('mengizinkan GET /auth/me dengan token hasil login (HTTP 200)', async () => {
    const { token } = await (await login(OWNER.email, OWNER_PASSWORD)).json();
    const response = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.user.email, OWNER.email);
    assert.equal(body.user.role, 'owner');
  });
});

describe('T4-B07 registrasi publik dinonaktifkan (negative case)', () => {
  it('POST /auth/register mengembalikan HTTP 404 sehingga akun tidak dapat dibuat lewat API', async () => {
    const response = await post('/auth/register', {
      name: 'Penyusup',
      email: 'penyusup@toko.test',
      password: 'PasswordBaru#1',
    });
    assert.equal(response.status, 404);
  });
});

describe('T4-B08 logout mencabut token (positive + security case)', () => {
  it('mengembalikan HTTP 200 lalu menolak token yang sama dengan HTTP 401', async () => {
    const { token } = await (await login(OWNER.email, OWNER_PASSWORD)).json();
    const headers = { Authorization: `Bearer ${token}` };

    const before = await fetch(`${baseUrl}/auth/me`, { headers });
    assert.equal(before.status, 200);

    const logout = await post('/auth/logout', {}, headers);
    assert.equal(logout.status, 200);
    assert.equal(insertedRevocations, 1);
    assert.ok(revokedJtis.has(jwt.decode(token).jti));

    const after = await fetch(`${baseUrl}/auth/me`, { headers });
    assert.equal(after.status, 401);
  });
});
