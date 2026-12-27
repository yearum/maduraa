import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.JWT_SECRET ??= 'product-endpoint-test-secret-at-least-32-characters';

const [{ default: app }, { default: pool }, { generateAuthToken }] = await Promise.all([
  import('../src/app.js'),
  import('../src/config/db.js'),
  import('../src/utils/authSecurity.js'),
]);

const productId = 'a3bb189e-8bf9-3888-9912-ace4e6543002';
const product = {
  id: productId,
  name: 'Produk Uji',
  selling_price: '15000',
  image_url: null,
};

let server;
let baseUrl;
let handleProductQuery;
let calls;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/products`;
});

beforeEach((t) => {
  calls = [];
  handleProductQuery = async () => ({ rows: [], rowCount: 0 });
  t.mock.method(pool, 'query', async (query, ...args) => {
    if (typeof query === 'string' && query.includes('FROM revoked_tokens')) {
      return { rows: [], rowCount: 0 };
    }
    calls.push({ query, params: args[0] || [] });
    return handleProductQuery(query, ...args);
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

const tokenFor = (role) =>
  generateAuthToken({
    id: productId,
    email: `${role}@example.com`,
    role,
  });

const request = (path = '', { method = 'GET', role = 'owner', body, token = true } = {}) => {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${tokenFor(role)}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  return fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
};

describe('product endpoints', () => {
  it('lists products with the existing response envelope and pagination', async () => {
    handleProductQuery = async (query) => {
      if (query.includes('COUNT(*) AS total')) return { rows: [{ total: '1' }] };
      return { rows: [product] };
    };

    const response = await request();
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.status, 'success');
    assert.deepEqual(body.data, [product]);
    assert.deepEqual(body.pagination, { page: 1, limit: 20, total: 1, totalPages: 1 });
  });

  it('rejects a category_id query that is not a UUID before querying the database', async () => {
    const response = await request('?category_id=abc');
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), {
      status: 'error',
      message: 'category_id harus berupa UUID yang valid',
    });
  });

  it('gets a product by UUID and returns 404 for an unknown UUID', async () => {
    handleProductQuery = async () => ({ rows: [product] });
    const found = await request(`/${productId}`);
    assert.equal(found.status, 200);
    assert.deepEqual((await found.json()).data, product);

    handleProductQuery = async () => ({ rows: [] });
    const missing = await request(`/${productId}`);
    assert.equal(missing.status, 404);
    assert.equal((await missing.json()).status, 'error');
  });

  it('returns is_low_stock as false for an out of stock product', async () => {
    const outOfStock = { ...product, stock: 0, min_stock: 5, is_low_stock: false };
    handleProductQuery = async () => ({ rows: [outOfStock] });

    const response = await request(`/${productId}`);

    assert.equal(response.status, 200);
    assert.equal((await response.json()).data.is_low_stock, false);
    assert.match(
      calls[0].query,
      /COALESCE\(\(p\.stock > 0 AND p\.stock <= p\.min_stock\), FALSE\)/,
    );
  });

  it('rejects malformed product UUIDs with 400', async () => {
    const response = await request('/not-a-uuid');
    assert.equal(response.status, 400);
  });

  it('creates a product and rejects missing, negative, or non-numeric required values', async () => {
    handleProductQuery = async () => ({ rows: [product] });
    const created = await request('', {
      method: 'POST',
      body: { name: 'Produk Uji', selling_price: 15000 },
    });
    assert.equal(created.status, 201);
    assert.deepEqual((await created.json()).data, product);

    const missing = await request('', { method: 'POST', body: { name: 'Produk Uji' } });
    assert.equal(missing.status, 400);
    const invalidPrice = await request('', {
      method: 'POST',
      body: { name: 'Produk Uji', selling_price: null },
    });
    assert.equal(invalidPrice.status, 400);
    assert.equal((await invalidPrice.json()).status, 'error');

    const negativePrice = await request('', {
      method: 'POST',
      body: { name: 'Produk Uji', selling_price: -1 },
    });
    assert.equal(negativePrice.status, 400);
  });

  it('updates a product and returns 404 when the UUID does not exist', async () => {
    handleProductQuery = async () => ({ rows: [product] });
    const updated = await request(`/${productId}`, {
      method: 'PUT',
      body: { selling_price: 16000 },
    });
    assert.equal(updated.status, 200);
    assert.deepEqual((await updated.json()).data, product);

    handleProductQuery = async () => ({ rows: [] });
    const missing = await request(`/${productId}`, {
      method: 'PUT',
      body: { name: 'Produk Uji' },
    });
    assert.equal(missing.status, 404);
  });

  it('rejects invalid update values and empty updates with 400', async () => {
    const invalidPrice = await request(`/${productId}`, {
      method: 'PUT',
      body: { selling_price: true },
    });
    assert.equal(invalidPrice.status, 400);

    const empty = await request(`/${productId}`, { method: 'PUT', body: {} });
    assert.equal(empty.status, 400);
  });

  it('rejects negative minimum stock and values outside PostgreSQL INTEGER range', async () => {
    for (const body of [
      { name: 'Produk Uji', selling_price: 1, min_stock: -1 },
      { name: 'Produk Uji', selling_price: 1, min_stock: 2147483648 },
      { name: 'Produk Uji', selling_price: 1, stock: 2147483648 },
    ]) {
      const response = await request('', { method: 'POST', body });
      assert.equal(response.status, 400);
    }
    assert.equal(calls.length, 0);
  });

  it('trims names and units and validates product unit and image_url', async () => {
    handleProductQuery = async () => ({ rows: [product] });
    const created = await request('', {
      method: 'POST',
      body: { name: '  Produk Uji  ', selling_price: 15000, unit: '  box  ' },
    });
    assert.equal(created.status, 201);
    assert.equal(calls.at(-1).params[1], 'Produk Uji');
    assert.equal(calls.at(-1).params[5], 'box');

    const updated = await request(`/${productId}`, {
      method: 'PUT',
      body: { name: '  Produk Edit  ' },
    });
    assert.equal(updated.status, 200);
    assert.equal(calls.at(-1).params[0], 'Produk Edit');

    for (const body of [
      { name: '   ', selling_price: 10 },
      { name: 'Produk', selling_price: 10, unit: '  ' },
      { name: 'Produk', selling_price: 10, unit: 'x'.repeat(21) },
      { name: 'Produk', selling_price: 10, image_url: 'javascript:alert(1)' },
      { name: 'Produk', selling_price: 10, image_url: 42 },
    ]) {
      const response = await request('', { method: 'POST', body });
      assert.equal(response.status, 400);
    }
  });

  it('trims SKU and stores an empty SKU as null', async () => {
    handleProductQuery = async () => ({ rows: [product] });
    const response = await request('', {
      method: 'POST',
      body: { name: 'Produk Uji', selling_price: 15000, sku: '   ' },
    });

    assert.equal(response.status, 201);
    assert.equal(calls.at(-1).params[7], null);

    await request('', {
      method: 'POST',
      body: { name: 'Produk Uji', selling_price: 15000, sku: '  SKU-01  ' },
    });
    assert.equal(calls.at(-1).params[7], 'SKU-01');
  });

  it('maps duplicate SKUs and missing categories to the agreed client errors', async () => {
    for (const [code, method, body, status, message] of [
      [
        '23505',
        'POST',
        { name: 'Produk', selling_price: 10, sku: 'A' },
        409,
        'SKU sudah digunakan',
      ],
      ['23505', 'PUT', { sku: 'A' }, 409, 'SKU sudah digunakan'],
      [
        '23503',
        'POST',
        { name: 'Produk', selling_price: 10, category_id: productId },
        400,
        'Kategori tidak ditemukan',
      ],
      ['23503', 'PUT', { category_id: productId }, 400, 'Kategori tidak ditemukan'],
    ]) {
      handleProductQuery = async () => {
        throw Object.assign(new Error('database detail'), { code });
      };
      const response = await request(method === 'POST' ? '' : `/${productId}`, { method, body });

      assert.equal(response.status, status);
      assert.equal((await response.json()).message, message);
    }
  });

  it('returns numeric empty statistics and registers /stats before /:id', async () => {
    const stats = {
      total_products: 0,
      low_stock_count: 0,
      out_of_stock_count: 0,
      inventory_value: 0,
      average_margin: 0,
    };
    handleProductQuery = async () => ({ rows: [stats] });

    for (const role of ['owner', 'cashier']) {
      const response = await request('/stats', { role });
      const body = await response.json();

      assert.equal(response.status, 200);
      assert.deepEqual(body.data, stats);
      assert.ok(Object.values(body.data).every((value) => typeof value === 'number'));
    }
    assert.equal(calls.length, 2);
    assert.match(calls[0].query, /low_stock_count/);
    assert.deepEqual(calls[0].params, [0]);
  });

  it('accepts a 20-character unit and rejects 21 characters with 400', async () => {
    handleProductQuery = async () => ({ rows: [product] });
    const accepted = await request('', {
      method: 'POST',
      body: { name: 'Produk Uji', selling_price: 15000, unit: 'x'.repeat(20) },
    });
    assert.equal(accepted.status, 201);
    assert.equal(calls.at(-1).params[5], 'x'.repeat(20));

    const callCount = calls.length;
    const rejected = await request('', {
      method: 'POST',
      body: { name: 'Produk Uji', selling_price: 15000, unit: 'x'.repeat(21) },
    });
    assert.equal(rejected.status, 400);
    assert.deepEqual(await rejected.json(), {
      status: 'error',
      message: 'unit harus berupa teks 1-20 karakter',
    });
    assert.equal(calls.length, callCount);
  });

  it('deletes a product and returns 404 when the UUID does not exist', async () => {
    handleProductQuery = async () => ({ rows: [product] });
    const deleted = await request(`/${productId}`, { method: 'DELETE' });
    assert.equal(deleted.status, 200);
    assert.equal((await deleted.json()).status, 'success');

    handleProductQuery = async () => ({ rows: [] });
    const missing = await request(`/${productId}`, { method: 'DELETE' });
    assert.equal(missing.status, 404);
  });

  it('requires a JWT for all five product routes', async () => {
    const requests = [
      request('', { token: false }),
      request(`/${productId}`, { token: false }),
      request('', { method: 'POST', body: {}, token: false }),
      request(`/${productId}`, { method: 'PUT', body: {}, token: false }),
      request(`/${productId}`, { method: 'DELETE', token: false }),
    ];
    const responses = await Promise.all(requests);
    assert.deepEqual(
      responses.map((response) => response.status),
      [401, 401, 401, 401, 401],
    );
  });

  it('allows cashiers to read products and denies them all mutations', async () => {
    handleProductQuery = async (query) =>
      query.includes('COUNT(*) AS total') ? { rows: [{ total: '1' }] } : { rows: [product] };
    assert.equal((await request('', { role: 'cashier' })).status, 200);
    assert.equal((await request(`/${productId}`, { role: 'cashier' })).status, 200);

    const responses = await Promise.all([
      request('', { method: 'POST', role: 'cashier', body: { name: 'Produk Uji' } }),
      request(`/${productId}`, { method: 'PUT', role: 'cashier', body: { name: 'Produk Uji' } }),
      request(`/${productId}`, { method: 'DELETE', role: 'cashier' }),
    ]);
    assert.deepEqual(
      responses.map((response) => response.status),
      [403, 403, 403],
    );
  });
});
