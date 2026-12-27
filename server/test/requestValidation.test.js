import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  authorizeRoles,
  validateCategory,
  validateLogin,
  validateLowStockThreshold,
  validatePagination,
  validateProduct,
  validateProductQuery,
  validateReportQuery,
  validateStoreProfile,
  validateTransaction,
} from '../src/middlewares/validateRequest.js';

const run = (middleware, req) => {
  const result = { statusCode: 200, body: undefined, passed: false };
  const res = {
    status(code) {
      result.statusCode = code;
      return this;
    },
    json(body) {
      result.body = body;
      return this;
    },
  };
  middleware(req, res, () => {
    result.passed = true;
  });
  return result;
};

describe('request validation', () => {
  it('rejects malformed login and out of range pagination', () => {
    assert.equal(run(validateLogin, { body: { email: '', password: 'x' } }).statusCode, 400);
    assert.equal(run(validatePagination, { query: { limit: '101' } }).statusCode, 400);
    assert.equal(run(validatePagination, { query: { page: '2', limit: '50' } }).passed, true);
    assert.equal(run(validatePagination, { query: { page: '9'.repeat(400) } }).statusCode, 400);
    assert.equal(run(validatePagination, { query: { page: ['1', '2'] } }).statusCode, 400);
    assert.equal(
      run(validatePagination, { query: { page: String(Number.MAX_SAFE_INTEGER), limit: '100' } })
        .statusCode,
      400,
    );
  });

  it('trims login email and rejects invalid or oversized credentials', () => {
    const body = { email: '  User@example.com  ', password: 'secret password' };
    assert.equal(run(validateLogin, { body }).passed, true);
    assert.equal(body.email, 'User@example.com');
    assert.equal(
      run(validateLogin, { body: { email: 'invalid-email', password: 'secret' } }).statusCode,
      400,
    );
    assert.equal(
      run(validateLogin, { body: { email: `${'a'.repeat(243)}@example.com`, password: 'secret' } })
        .statusCode,
      400,
    );
    assert.equal(
      run(validateLogin, { body: { email: 'user@example.com', password: 'é'.repeat(37) } })
        .statusCode,
      400,
    );
  });

  it('rejects invalid product values and transaction items', () => {
    assert.equal(run(validateProduct, { body: { selling_price: -1 } }).statusCode, 400);
    assert.equal(run(validateProduct, { body: { stock: 2 } }).passed, true);
    for (const stock of ['2', '', null]) {
      assert.deepEqual(run(validateProduct, { body: { stock } }), {
        statusCode: 400,
        body: { status: 'error', message: 'stock harus berupa bilangan bulat non-negatif' },
        passed: false,
      });
    }
    assert.equal(
      run(validateTransaction, { body: { items: [{ product_id: '1', quantity: 1 }] } }).statusCode,
      400,
    );
  });

  it('validates product query input and low stock thresholds', () => {
    assert.equal(
      run(validateProductQuery, { query: { category_id: 'abc' } }).body.message,
      'category_id harus berupa UUID yang valid',
    );
    assert.equal(run(validateProductQuery, { query: { search: 'x'.repeat(101) } }).statusCode, 400);
    assert.equal(run(validateProductQuery, { query: { search: '  kopi  ' } }).passed, true);
    assert.equal(
      run(validateLowStockThreshold, { query: { low_stock_threshold: '0' } }).passed,
      true,
    );
    assert.equal(
      run(validateLowStockThreshold, { query: { low_stock_threshold: '1000' } }).passed,
      true,
    );
    for (const value of ['-1', '1001', '1.5', 'abc']) {
      assert.equal(
        run(validateLowStockThreshold, { query: { low_stock_threshold: value } }).statusCode,
        400,
      );
    }
  });

  it('trims valid product name/unit and validates image URLs', () => {
    const body = { name: '  Kopi  ', unit: '  pcs  ', image_url: 'https://example.com/kopi.png' };
    assert.equal(run(validateProduct, { body }).passed, true);
    assert.equal(body.name, 'Kopi');
    assert.equal(body.unit, 'pcs');
    assert.equal(run(validateProduct, { body: { unit: 'x'.repeat(20) } }).passed, true);
    const oversizedUnit = run(validateProduct, { body: { unit: 'x'.repeat(21) } });
    assert.equal(oversizedUnit.statusCode, 400);
    assert.deepEqual(oversizedUnit.body, {
      status: 'error',
      message: 'unit harus berupa teks 1-20 karakter',
    });
    assert.equal(run(validateProduct, { body: { image_url: null } }).passed, true);
    assert.equal(run(validateProduct, { body: { image_url: 'file:///tmp/a' } }).statusCode, 400);
  });

  it('trims category names and rejects empty, wrong-type, or oversized names', () => {
    assert.equal(run(validateCategory, { body: { name: '  ' } }).statusCode, 400);
    assert.equal(run(validateCategory, { body: { name: 1 } }).statusCode, 400);
    assert.equal(run(validateCategory, { body: { name: 'x'.repeat(101) } }).statusCode, 400);
    const body = { name: '  Drink  ' };
    assert.equal(run(validateCategory, { body }).passed, true);
    assert.equal(body.name, 'Drink');
  });

  it('trims store profile fields and normalizes an empty WhatsApp number', () => {
    const body = {
      owner_name: '  Pemilik Warung  ',
      store_name: '  Warung Baru  ',
      whatsapp_number: '  081234567890  ',
    };
    assert.equal(run(validateStoreProfile, { body }).passed, true);
    assert.deepEqual(body, {
      owner_name: 'Pemilik Warung',
      store_name: 'Warung Baru',
      whatsapp_number: '081234567890',
    });

    const emptyNumber = {
      owner_name: 'Pemilik',
      store_name: 'Warung',
      whatsapp_number: '',
    };
    assert.equal(run(validateStoreProfile, { body: emptyNumber }).passed, true);
    assert.equal(emptyNumber.whatsapp_number, null);
  });

  it('returns a field-specific error for invalid store profile values', () => {
    for (const [body, field] of [
      [{ owner_name: ' ', store_name: 'Warung' }, 'owner_name'],
      [{ owner_name: 'Pemilik', store_name: ' '.repeat(2) }, 'store_name'],
      [{ owner_name: 'x'.repeat(101), store_name: 'Warung' }, 'owner_name'],
      [{ owner_name: 'Pemilik', store_name: 'Warung', whatsapp_number: '08123' }, 'whatsapp_number'],
    ]) {
      const result = run(validateStoreProfile, { body });
      assert.equal(result.statusCode, 400);
      assert.equal(result.body.status, 'error');
      assert.match(result.body.message, new RegExp(field));
    }
  });

  it('rejects transaction quantities outside PostgreSQL INTEGER range', () => {
    const productId = 'a3bb189e-8bf9-3888-9912-ace4e6543002';
    assert.equal(
      run(validateTransaction, {
        body: { items: [{ product_id: productId, quantity: 2147483648 }] },
      }).statusCode,
      400,
    );
    assert.equal(
      run(validateTransaction, {
        body: { items: [{ product_id: productId, quantity: '2' }] },
      }).statusCode,
      400,
    );
  });

  it('enforces role checks and report date ranges', () => {
    assert.equal(run(authorizeRoles('owner'), { user: { role: 'cashier' } }).statusCode, 403);
    assert.equal(run(authorizeRoles('owner'), { user: { role: 'owner' } }).passed, true);
    assert.equal(run(authorizeRoles('owner'), {}).statusCode, 403);
    assert.equal(
      run(validateReportQuery, { query: { start_date: '2026-02-30', end_date: '2026-03-01' } })
        .statusCode,
      400,
    );
    assert.equal(run(validateReportQuery, { query: { type: 'weekly' } }).passed, true);
  });
});
