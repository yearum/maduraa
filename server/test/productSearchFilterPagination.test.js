import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.JWT_SECRET ??= 'product-search-test-secret-at-least-32-characters';

const [{ default: app }, { default: pool }, { generateAuthToken }] = await Promise.all([
  import('../src/app.js'),
  import('../src/config/db.js'),
  import('../src/utils/authSecurity.js'),
]);

const userId = 'a3bb189e-8bf9-3888-9912-ace4e6543002';
const categoryId = 'b3bb189e-8bf9-3888-9912-ace4e6543003';
const products = [
  { id: 'c3bb189e-8bf9-3888-9912-ace4e6543004', name: 'Kopi Arabika', category_id: categoryId },
  { id: 'd3bb189e-8bf9-3888-9912-ace4e6543005', name: 'Teh Kopi', category_id: categoryId },
  { id: 'e3bb189e-8bf9-3888-9912-ace4e6543006', name: 'Kopi Susu', category_id: userId },
];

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
  t.mock.method(pool, 'query', async (query, params = []) => {
    if (typeof query === 'string' && query.includes('FROM revoked_tokens')) {
      return { rows: [], rowCount: 0 };
    }
    calls.push({ query, params: [...params] });
    return handleProductQuery(query, params);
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

const token = generateAuthToken({ id: userId, email: 'owner@example.com', role: 'owner' });
const request = (query = '') =>
  fetch(`${baseUrl}${query}`, { headers: { Authorization: `Bearer ${token}` } });
const isCountQuery = ({ query }) => query.includes('COUNT(*) AS total');
const returnNoProducts = () => {
  handleProductQuery = async (query) =>
    query.includes('COUNT(*) AS total') ? { rows: [{ total: '0' }] } : { rows: [] };
};

describe('product search, filtering, and pagination', () => {
  it('searches case-insensitively and matches a partial product name', async () => {
    handleProductQuery = async (query, params) => {
      if (query.includes('COUNT(*) AS total')) return { rows: [{ total: '3' }] };
      const term = params.find((value) => typeof value === 'string' && value.startsWith('%'));
      const keyword = term.slice(1, -1).toLocaleLowerCase();
      return { rows: products.filter(({ name }) => name.toLocaleLowerCase().includes(keyword)) };
    };

    const response = await request('?search=KoPi');
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(
      body.data.map(({ name }) => name),
      ['Kopi Arabika', 'Teh Kopi', 'Kopi Susu'],
    );
    const searchCall = calls.find((call) => !isCountQuery(call));
    assert.ok(searchCall.params.includes('%KoPi%'));
    assert.ok(!searchCall.query.includes('KoPi'));
  });

  it('returns an empty data array when the search keyword is not found', async () => {
    handleProductQuery = async (query) =>
      query.includes('COUNT(*) AS total') ? { rows: [{ total: '0' }] } : { rows: [] };

    const response = await request('?search=tidak-ada');
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(body.data, []);
    assert.equal(calls.find((call) => !isCountQuery(call)).params[0], '%tidak-ada%');
  });

  it('treats percent, underscore, and backslash in search as literal characters', async () => {
    handleProductQuery = async (query) =>
      query.includes('COUNT(*) AS total') ? { rows: [{ total: '0' }] } : { rows: [] };

    const response = await request('?search=%20%25_%5C%20');
    assert.equal(response.status, 200);
    const searchCall = calls.find((call) => !isCountQuery(call));
    assert.equal(searchCall.params[0], '%\\%\\_\\\\%');
    assert.ok(searchCall.query.includes("ESCAPE E'\\\\'"));
  });

  it('rejects overlong, repeated, and structured search values before querying the database', async () => {
    for (const query of [`?search=${'a'.repeat(101)}`, '?search=a&search=b', '?search[a]=b']) {
      const response = await request(query);

      assert.equal(response.status, 400, query);
      assert.deepEqual(await response.json(), {
        status: 'error',
        message: 'search harus berupa teks maksimal 100 karakter',
      });
      assert.equal(calls.length, 0, query);
    }
  });

  it('accepts a search value exactly 100 characters long', async () => {
    returnNoProducts();
    const search = 'a'.repeat(100);
    const response = await request(`?search=${search}`);

    assert.equal(response.status, 200);
    assert.ok(calls.length > 0);
    assert.equal(calls.find((call) => !isCountQuery(call)).params[0], `%${search}%`);
  });

  it('treats an empty or whitespace-only search as no search filter', async () => {
    returnNoProducts();
    for (const query of ['?search=', '?search=%20%20']) {
      const response = await request(query);

      assert.equal(response.status, 200, query);
      assert.ok(calls.length > 0, query);
      assert.ok(
        calls.every((call) => !call.query.includes('ILIKE')),
        query,
      );
      calls = [];
    }
  });

  it('keeps SQL injection strings in query parameters and out of SQL text', async () => {
    returnNoProducts();
    for (const search of ["' OR 1=1 --", "'; DROP TABLE products; --"]) {
      const response = await request(`?search=${encodeURIComponent(search)}`);

      assert.equal(response.status, 200, search);
      assert.ok(calls.length > 0, search);
      assert.ok(
        calls.every(({ query }) => !query.includes(search)),
        search,
      );
      assert.ok(
        calls.every(({ params }) => params.includes(`%${search}%`)),
        search,
      );
      calls = [];
    }
  });

  it('accepts Unicode and emoji totaling 100 JavaScript string units', async () => {
    returnNoProducts();
    const search = '🙂'.repeat(50);
    assert.equal(search.length, 100);

    const response = await request(`?search=${encodeURIComponent(search)}`);

    assert.equal(response.status, 200);
    assert.equal(calls.find((call) => !isCountQuery(call)).params[0], `%${search}%`);
  });

  it('filters products by category_id', async () => {
    handleProductQuery = async (query, params) =>
      query.includes('COUNT(*) AS total')
        ? { rows: [{ total: '2' }] }
        : { rows: products.filter(({ category_id }) => category_id === params[0]) };

    const response = await request(`?category_id=${categoryId}`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(
      body.data.map(({ name }) => name),
      ['Kopi Arabika', 'Teh Kopi'],
    );
    assert.ok(calls.every(({ params }) => params[0] === categoryId));
  });

  it('combines search and category_id filters', async () => {
    handleProductQuery = async (query, params) => {
      if (query.includes('COUNT(*) AS total')) return { rows: [{ total: '2' }] };
      return {
        rows: products.filter(
          ({ name, category_id }) =>
            name.toLowerCase().includes(params[0].slice(1, -1).toLowerCase()) &&
            category_id === params[1],
        ),
      };
    };

    const response = await request(`?search=kopi&category_id=${categoryId}`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(
      body.data.map(({ name }) => name),
      ['Kopi Arabika', 'Teh Kopi'],
    );
    assert.deepEqual(calls[0].params.slice(0, 2), ['%kopi%', categoryId]);
  });

  it('searches SKU and category name while keeping the OR grouped with category_id', async () => {
    returnNoProducts();
    const response = await request(`?search=SKU-77&category_id=${categoryId}`);

    assert.equal(response.status, 200);
    for (const { query, params } of calls) {
      assert.match(
        query,
        /AND \(p\.name ILIKE[\s\S]*OR p\.sku ILIKE[\s\S]*OR c\.name ILIKE[\s\S]*\)/,
      );
      assert.match(query, /AND p\.category_id = \$2/);
      assert.deepEqual(params.slice(0, 2), ['%SKU-77%', categoryId]);
    }
  });

  it('filters active and inactive products with the same count and data predicate', async () => {
    returnNoProducts();
    for (const [status, expected] of [
      ['active', true],
      ['inactive', false],
    ]) {
      const response = await request(`?status=${status}`);

      assert.equal(response.status, 200);
      assert.equal(calls.length, 2);
      assert.ok(calls.every(({ query }) => query.includes('p.is_active = $1')));
      assert.ok(calls.every(({ params }) => params[0] === expected));
      calls = [];
    }
  });

  it('filters low-stock and non-low-stock products in both count and data queries', async () => {
    returnNoProducts();
    for (const [value, expression] of [
      ['true', 'p.stock > 0 AND p.stock <= p.min_stock'],
      ['false', 'NOT COALESCE((p.stock > 0 AND p.stock <= p.min_stock), FALSE)'],
    ]) {
      const response = await request(`?low_stock=${value}`);

      assert.equal(response.status, 200);
      assert.equal(calls.length, 2);
      assert.ok(calls.every(({ query }) => query.includes(expression)));
      calls = [];
    }
  });

  it('combines all filters with pagination and keeps count filters identical', async () => {
    returnNoProducts();
    const response = await request(
      `?search=SKU-77&category_id=${categoryId}&status=inactive&low_stock=true&page=2&limit=5`,
    );

    assert.equal(response.status, 200);
    const [countCall, dataCall] = calls;
    for (const condition of [
      'p.name ILIKE',
      'p.sku ILIKE',
      'c.name ILIKE',
      'p.category_id = $2',
      'p.is_active = $3',
      'p.stock > 0 AND p.stock <= p.min_stock',
    ]) {
      assert.ok(countCall.query.includes(condition));
      assert.ok(dataCall.query.includes(condition));
    }
    assert.deepEqual(countCall.params, ['%SKU-77%', categoryId, false]);
    assert.deepEqual(dataCall.params, ['%SKU-77%', categoryId, false, 5, 5]);
    assert.match(dataCall.query, /ORDER BY p\.created_at DESC, p\.id DESC/);
  });

  it('rejects invalid status and low_stock values before querying the database', async () => {
    for (const [query, message] of [
      ['?status=paused', 'status harus active atau inactive'],
      ['?low_stock=yes', 'low_stock harus bernilai true atau false'],
    ]) {
      const response = await request(query);
      assert.equal(response.status, 400);
      assert.equal((await response.json()).message, message);
    }
    assert.equal(calls.length, 0);
  });

  it('uses page=1 and limit=20 by default', async () => {
    handleProductQuery = async (query) =>
      query.includes('COUNT(*) AS total') ? { rows: [{ total: '1' }] } : { rows: [products[0]] };

    const response = await request();
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(body.pagination, { page: 1, limit: 20, total: 1, totalPages: 1 });
    assert.deepEqual(calls.find((call) => !isCountQuery(call)).params, [20, 0]);
  });

  it('accepts the maximum limit of 100', async () => {
    handleProductQuery = async (query) =>
      query.includes('COUNT(*) AS total') ? { rows: [{ total: '0' }] } : { rows: [] };

    const response = await request('?limit=100');
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.pagination.limit, 100);
    assert.deepEqual(calls.find((call) => !isCountQuery(call)).params, [100, 0]);
  });

  it('rejects zero, negative, and non-numeric page and limit values', async () => {
    for (const [key, value] of [
      ['page', '0'],
      ['page', '-1'],
      ['page', 'abc'],
      ['limit', '0'],
      ['limit', '-1'],
      ['limit', 'abc'],
    ]) {
      const response = await request(`?${key}=${encodeURIComponent(value)}`);
      assert.equal(response.status, 400, `${key}=${value}`);
      assert.deepEqual(await response.json(), {
        status: 'error',
        message: `${key} harus berupa bilangan positif`,
      });
    }

    const tooLarge = await request('?limit=101');
    assert.equal(tooLarge.status, 400);
    assert.deepEqual(await tooLarge.json(), { status: 'error', message: 'limit maksimal 100' });
    assert.equal(calls.length, 0);
  });

  it('calculates the offset correctly for pages after the first', async () => {
    handleProductQuery = async (query) =>
      query.includes('COUNT(*) AS total') ? { rows: [{ total: '45' }] } : { rows: [products[0]] };

    const response = await request('?page=3&limit=10');
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(calls.find((call) => !isCountQuery(call)).params, [10, 20]);
    assert.deepEqual(body.pagination, { page: 3, limit: 10, total: 45, totalPages: 5 });
  });

  it('returns accurate pagination metadata when total is zero', async () => {
    handleProductQuery = async (query) =>
      query.includes('COUNT(*) AS total') ? { rows: [{ total: '0' }] } : { rows: [] };

    const response = await request('?page=2&limit=10');
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(body.pagination, { page: 2, limit: 10, total: 0, totalPages: 0 });
    assert.deepEqual(body.data, []);
  });
});
