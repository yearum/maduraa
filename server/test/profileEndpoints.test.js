import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.JWT_SECRET ??= 'profile-endpoints-test-secret-at-least-32-characters';

const [{ default: app }, { default: pool }, { generateAuthToken }] = await Promise.all([
  import('../src/app.js'),
  import('../src/config/db.js'),
  import('../src/utils/authSecurity.js'),
]);

const ownerId = 'a3bb189e-8bf9-3888-9912-ace4e6543002';
const cashierId = 'b3bb189e-8bf9-3888-9912-ace4e6543003';
let server;
let baseUrl;
let ownerProfile;
let cashierProfile;
let calls;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/profile`;
});

beforeEach((t) => {
  ownerProfile = {
    id: ownerId,
    name: 'Nama Owner',
    email: 'owner@example.com',
    role: 'owner',
    store_name: 'Warung Maduraa',
    whatsapp_number: null,
  };
  cashierProfile = {
    id: cashierId,
    name: 'Kasir',
    email: 'cashier@example.com',
    role: 'cashier',
    store_name: 'Warung Maduraa',
    whatsapp_number: null,
  };
  calls = [];
  t.mock.method(pool, 'query', async (query, params = []) => {
    if (typeof query === 'string' && query.includes('FROM revoked_tokens')) {
      return { rows: [], rowCount: 0 };
    }
    calls.push({ query, params });
    if (query.includes('UPDATE public.profiles')) {
      [ownerProfile.name, ownerProfile.store_name, ownerProfile.whatsapp_number] = params;
      return { rows: [toApiProfile(ownerProfile)], rowCount: 1 };
    }
    if (query.includes('WHERE role = \'owner\'')) {
      return { rows: [{ store_name: ownerProfile.store_name, whatsapp_number: ownerProfile.whatsapp_number }], rowCount: 1 };
    }
    const profile = params[0] === ownerId ? ownerProfile : params[0] === cashierId ? cashierProfile : null;
    return { rows: profile ? [toApiProfile(profile)] : [], rowCount: profile ? 1 : 0 };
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

const toApiProfile = (profile) => ({
  id: profile.id,
  owner_name: profile.name,
  email: profile.email,
  role: profile.role,
  store_name: profile.store_name,
  whatsapp_number: profile.whatsapp_number,
});
const tokenFor = (role) =>
  generateAuthToken({
    id: role === 'owner' ? ownerId : cashierId,
    email: `${role}@example.com`,
    role,
  });
const request = (role, options = {}) =>
  fetch(baseUrl, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(role ? { Authorization: `Bearer ${tokenFor(role)}` } : {}),
      ...options.headers,
    },
  });
const validBody = {
  owner_name: 'Pemilik Baru',
  store_name: 'Warung Baru',
  whatsapp_number: '081234567890',
};

describe('store profile endpoints', () => {
  it('returns the database profile for owner and cashier', async () => {
    for (const role of ['owner', 'cashier']) {
      const response = await request(role);
      const body = await response.json();
      assert.equal(response.status, 200);
      assert.equal(body.message, 'Profil warung berhasil diambil');
      assert.equal(body.data.role, role);
      assert.equal(body.data.owner_name, role === 'owner' ? 'Nama Owner' : 'Kasir');
      assert.equal(body.data.store_name, 'Warung Maduraa');
      assert.equal(body.data.whatsapp_number, null);
    }
    assert.match(calls[2].query, /WHERE role = 'owner'\s+ORDER BY created_at ASC\s+LIMIT 1/);
  });

  it('returns 200 with a null WhatsApp number when it has not been set', async () => {
    const response = await request('owner');
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.data.whatsapp_number, null);
  });

  it('updates the owner profile and serves the same data to owner and cashier', async () => {
    const update = await request('owner', {
      method: 'PUT',
      body: JSON.stringify(validBody),
    });
    const updateBody = await update.json();
    assert.equal(update.status, 200);
    assert.equal(updateBody.message, 'Profil warung berhasil diperbarui');
    assert.deepEqual(updateBody.data, {
      id: ownerId,
      owner_name: 'Pemilik Baru',
      email: 'owner@example.com',
      role: 'owner',
      store_name: 'Warung Baru',
      whatsapp_number: '081234567890',
    });
    assert.deepEqual(calls.find((call) => call.query.includes('UPDATE public.profiles')).params, [
      'Pemilik Baru',
      'Warung Baru',
      '081234567890',
      ownerId,
    ]);

    for (const role of ['owner', 'cashier']) {
      const response = await request(role);
      const body = await response.json();
      assert.equal(response.status, 200);
      assert.equal(body.data.store_name, updateBody.data.store_name);
      assert.equal(body.data.whatsapp_number, updateBody.data.whatsapp_number);
    }
  });

  it('normalizes null and empty WhatsApp values to null', async () => {
    for (const whatsapp_number of [null, '']) {
      const response = await request('owner', {
        method: 'PUT',
        body: JSON.stringify({ ...validBody, whatsapp_number }),
      });
      const body = await response.json();
      assert.equal(response.status, 200);
      assert.equal(body.data.whatsapp_number, null);
      assert.equal(ownerProfile.whatsapp_number, null);
    }
  });

  it('rejects blank owner_name, blank store_name, and malformed WhatsApp numbers', async () => {
    for (const [input, field] of [
      [{ ...validBody, owner_name: ' ' }, 'owner_name'],
      [{ ...validBody, store_name: '' }, 'store_name'],
      [{ ...validBody, whatsapp_number: '12345' }, 'whatsapp_number'],
    ]) {
      const response = await request('owner', {
        method: 'PUT',
        body: JSON.stringify(input),
      });
      const body = await response.json();
      assert.equal(response.status, 400);
      assert.equal(body.status, 'error');
      assert.match(body.message, new RegExp(field));
    }
    assert.equal(calls.length, 0);
  });

  it('denies cashier updates and requests without a token', async () => {
    const cashierUpdate = await request('cashier', {
      method: 'PUT',
      body: JSON.stringify(validBody),
    });
    assert.equal(cashierUpdate.status, 403);
    assert.equal(calls.length, 0);

    const noToken = await request(null);
    assert.equal(noToken.status, 401);
    assert.equal(calls.length, 0);
  });
});
