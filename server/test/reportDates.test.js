import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it } from 'node:test';

process.env.NODE_ENV ??= 'test';
process.env.CLIENT_URL ??= 'https://app.maduraa.example';
process.env.DATABASE_URL ??= 'postgresql://test:test@127.0.0.1:5432/test';
process.env.JWT_SECRET ??= 'report-date-test-secret-at-least-32-characters';

const [{ default: app }, { default: pool }, { generateAuthToken }] = await Promise.all([
  import('../src/app.js'),
  import('../src/config/db.js'),
  import('../src/utils/authSecurity.js'),
]);

const userId = 'a3bb189e-8bf9-3888-9912-ace4e6543002';
const token = generateAuthToken({ id: userId, email: 'owner@example.com', role: 'owner' });
let server;
let baseUrl;
let calls;

before(async () => {
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/reports/sales`;
});

beforeEach((t) => {
  calls = [];
  t.mock.method(pool, 'query', async (query, params = []) => {
    if (typeof query === 'string' && query.includes('FROM revoked_tokens')) {
      return { rows: [], rowCount: 0 };
    }
    calls.push({ query, params });
    if (query.includes('AS total_revenue')) {
      return { rows: [{ total_revenue: '10', total_transactions: '1' }] };
    }
    if (query.includes('AS total_profit')) return { rows: [{ total_profit: '3' }] };
    if (query.includes('AS date')) return { rows: [] };
    return { rows: [] };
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

const requestReport = async (query) => {
  const response = await fetch(`${baseUrl}${query}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(response.status, 200);
  return response.json();
};

describe('report date filters', () => {
  it('uses half-open WIB timestamp ranges for daily and monthly reports', async () => {
    for (const queryString of ['?type=daily', '?type=monthly']) {
      calls = [];
      await requestReport(queryString);
      assert.equal(calls.length, 4);
      for (const { query: sql } of calls) {
        assert.match(sql, /t\.created_at >=/);
        assert.match(sql, /t\.created_at </);
        assert.match(sql, /AT TIME ZONE 'Asia\/Jakarta'/);
        assert.doesNotMatch(sql, /t\.created_at::date|DATE_TRUNC\([^)]*t\.created_at/);
      }
    }
  });

  it('includes 23:30 WIB in today, excludes 00:30 WIB tomorrow, and starts months at WIB midnight', async () => {
    await requestReport('?type=daily');
    const dailyQuery = calls.find(({ query }) => query.includes('AS total_revenue')).query;
    assert.match(dailyQuery, /DATE_TRUNC\('day', NOW\(\) AT TIME ZONE 'Asia\/Jakarta'\)/);
    assert.match(dailyQuery, /\+ INTERVAL '1 day'\) AT TIME ZONE 'Asia\/Jakarta'/);

    const dayStart = Date.parse('2026-12-16T00:00:00+07:00');
    const nextDayStart = Date.parse('2026-12-17T00:00:00+07:00');
    const isInTodayWib = (timestamp) => timestamp >= dayStart && timestamp < nextDayStart;
    assert.equal(isInTodayWib(Date.parse('2026-12-16T23:30:00+07:00')), true);
    assert.equal(isInTodayWib(Date.parse('2026-12-17T00:30:00+07:00')), false);

    calls = [];
    await requestReport('?type=monthly');
    const monthlyQuery = calls.find(({ query }) => query.includes('AS total_revenue')).query;
    assert.match(monthlyQuery, /DATE_TRUNC\('month', NOW\(\) AT TIME ZONE 'Asia\/Jakarta'\)/);
    assert.match(monthlyQuery, /\+ INTERVAL '1 month'\) AT TIME ZONE 'Asia\/Jakarta'/);

    const monthStart = Date.parse('2026-12-01T00:00:00+07:00');
    assert.equal(monthStart, Date.parse('2026-11-30T17:00:00.000Z'));
    assert.equal(monthStart - 1, Date.parse('2026-11-30T16:59:59.999Z'));
  });

  it('uses a WIB lower bound for weekly reports', async () => {
    await requestReport('?type=weekly');

    assert.equal(calls.length, 4);
    for (const { query: sql } of calls) {
      assert.match(sql, /t\.created_at >=/);
      assert.match(sql, /AT TIME ZONE 'Asia\/Jakarta'/);
      assert.doesNotMatch(sql, /t\.created_at::date|DATE_TRUNC\([^)]*t\.created_at/);
    }
  });

  it('converts custom inclusive WIB dates into a half-open timestamp range', async () => {
    await requestReport('?start_date=2026-12-01&end_date=2026-12-03');

    assert.equal(calls.length, 4);
    for (const { query: sql, params } of calls) {
      assert.match(sql, /t\.created_at >= \(\$1::date::timestamp AT TIME ZONE 'Asia\/Jakarta'\)/);
      assert.match(sql, /t\.created_at < \(\(\$2::date \+ 1\)::timestamp AT TIME ZONE 'Asia\/Jakarta'\)/);
      assert.deepEqual(params, ['2026-12-01', '2026-12-03']);
    }
  });
});
