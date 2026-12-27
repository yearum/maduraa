import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.JWT_SECRET ??= 'dashboard-summary-test-secret-at-least-32-characters';

const [{ default: app }, { default: pool }, { generateAuthToken }] = await Promise.all([
  import('../src/app.js'),
  import('../src/config/db.js'),
  import('../src/utils/authSecurity.js'),
]);

const userId = 'a3bb189e-8bf9-3888-9912-ace4e6543002';
const lowStockProduct = {
  id: 'b3bb189e-8bf9-3888-9912-ace4e6543002',
  name: 'Kopi',
  stock: 3,
  min_stock: 5,
  unit: 'pcs',
};

let server;
let baseUrl;
let calls;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/dashboard/summary`;
});

beforeEach((t) => {
  calls = [];
  t.mock.method(pool, 'query', async (query) => {
    if (typeof query === 'string' && query.includes('FROM revoked_tokens')) {
      return { rows: [], rowCount: 0 };
    }
    calls.push(query);
    if (query.includes('FROM products')) return { rows: [lowStockProduct], rowCount: 1 };
    if (query.includes('COUNT(*) AS count')) return { rows: [{ count: '2' }], rowCount: 1 };
    if (query.includes('AS profit')) return { rows: [{ profit: '12.5' }], rowCount: 1 };
    if (query.includes('AS revenue')) return { rows: [{ revenue: '100.25' }], rowCount: 1 };
    return { rows: [{ id: lowStockProduct.id, name: 'Kopi', unit: 'pcs', total_sold: '4' }], rowCount: 1 };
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

describe('dashboard summary endpoint', () => {
  it('returns the existing summary fields and min_stock for active low-stock products', async () => {
    const response = await fetch(baseUrl, {
      headers: { Authorization: `Bearer ${tokenFor('owner')}` },
    });
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(body.data, {
      today_revenue: 100.25,
      month_revenue: 100.25,
      today_transactions: 2,
      month_profit_estimate: 12.5,
      top_products: [{ id: lowStockProduct.id, name: 'Kopi', unit: 'pcs', total_sold: '4' }],
      low_stock_products: [lowStockProduct],
    });

    const lowStockQuery = calls.find((query) => query.includes('FROM products'));
    assert.ok(lowStockQuery);
    assert.match(lowStockQuery, /SELECT id, name, stock, min_stock, unit/);
    assert.match(lowStockQuery, /stock <= COALESCE\(min_stock, 5\)/);
    assert.match(lowStockQuery, /is_active = TRUE/);
  });

  it('uses sargable WIB timestamp ranges for summary date filters', async () => {
    await fetch(baseUrl, { headers: { Authorization: `Bearer ${tokenFor('owner')}` } });

    const dateQueries = calls.filter((query) => /created_at\s*>=/.test(query));
    assert.equal(dateQueries.length, 5);
    for (const query of dateQueries) {
      assert.match(query, /created_at >=/);
      assert.match(query, /created_at </);
      assert.match(query, /AT TIME ZONE 'Asia\/Jakarta'/);
      assert.doesNotMatch(query, /created_at::date|DATE_TRUNC\([^)]*created_at/);
    }
  });

  it('keeps summary access restricted to owners', async () => {
    const response = await fetch(baseUrl, {
      headers: { Authorization: `Bearer ${tokenFor('cashier')}` },
    });

    assert.equal(response.status, 403);
    assert.equal(calls.length, 0);
  });
});
