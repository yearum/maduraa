import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.JWT_SECRET ??= 'dashboard-stats-test-secret-at-least-32-characters';

const [{ default: app }, { default: pool }, { generateAuthToken }] = await Promise.all([
  import('../src/app.js'),
  import('../src/config/db.js'),
  import('../src/utils/authSecurity.js'),
]);

const userId = 'a3bb189e-8bf9-3888-9912-ace4e6543002';
const stats = {
  total_products: 12,
  total_stock: 45,
  inventory_value: 1250.5,
  out_of_stock: 2,
  low_stock: 3,
  total_categories: 4,
  today_transactions: 5,
  today_sales: 750.25,
  month_transactions: 21,
  month_sales: 3900.75,
};

let server;
let baseUrl;
let calls;
let failQuery;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/dashboard/stats`;
});

beforeEach((t) => {
  calls = [];
  failQuery = false;
  t.mock.method(pool, 'query', async (query, params = []) => {
    if (typeof query === 'string' && query.includes('FROM revoked_tokens')) {
      return { rows: [], rowCount: 0 };
    }
    calls.push({ query, params });
    if (failQuery) throw new Error('sensitive database error');
    return { rows: [stats], rowCount: 1 };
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

const tokenFor = (role) => generateAuthToken({ id: userId, email: `${role}@example.com`, role });
const request = (query = '', role = 'owner', token = true) =>
  fetch(`${baseUrl}${query}`, {
    headers: token ? { Authorization: `Bearer ${tokenFor(role)}` } : {},
  });

describe('dashboard stats endpoint', () => {
  it('returns numeric statistics for owner and cashier', async () => {
    for (const role of ['owner', 'cashier']) {
      const response = await request('', role);
      const body = await response.json();

      assert.equal(response.status, 200);
      assert.equal(body.status, 'success');
      assert.deepEqual(body.data, stats);
      for (const value of Object.values(body.data)) assert.equal(typeof value, 'number');
    }
    assert.equal(calls.length, 2);
    assert.ok(calls[0].query.includes('FROM transaction_items') === false);
    assert.equal((calls[0].query.match(/COUNT\(\*\)::int/g) || []).length, 6);
    assert.deepEqual(calls[0].params, [10]);
  });

  it('uses the supplied threshold as the only SQL parameter', async () => {
    const response = await request('?low_stock_threshold=25', 'cashier');
    assert.equal(response.status, 200);
    assert.deepEqual(calls[0].params, [25]);
    assert.match(calls[0].query, /stock <= \$1/);
  });

  it('uses WIB day and month boundaries for transaction statistics', async () => {
    await request();

    assert.match(calls[0].query, /DATE_TRUNC\('day', NOW\(\) AT TIME ZONE 'Asia\/Jakarta'\)/);
    assert.match(calls[0].query, /DATE_TRUNC\('month', NOW\(\) AT TIME ZONE 'Asia\/Jakarta'\)/);
    assert.match(calls[0].query, /AS today_end/);
    assert.match(calls[0].query, /AS month_end/);
    assert.doesNotMatch(calls[0].query, /CURRENT_DATE/);
  });

  it('rejects a missing token and invalid thresholds before querying stats', async () => {
    assert.equal((await request('', 'owner', false)).status, 401);
    for (const threshold of ['-1', '1001', '1.5', 'abc']) {
      const response = await request(`?low_stock_threshold=${threshold}`);
      assert.equal(response.status, 400);
      assert.equal(
        (await response.json()).message,
        'low_stock_threshold harus berupa bilangan bulat antara 0 dan 1000',
      );
    }
    assert.equal(calls.length, 0);
  });

  it('returns a generic server error when the database query fails', async () => {
    failQuery = true;
    const response = await request();
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), {
      status: 'error',
      message: 'Terjadi kesalahan pada server',
    });
  });
});
