import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE_URL = 'https://maduraa-server.vercel.app';
const REQUEST_TIMEOUT_MS = 5000;
const SCRIPT_DIRECTORY = dirname(fileURLToPath(import.meta.url));
const REPORT_PATH = resolve(SCRIPT_DIRECTORY, '../../docs/api_health_check.md');
const now = new Date();
const testDate = new Intl.DateTimeFormat('id-ID', {
  timeZone: 'Asia/Jakarta',
  dateStyle: 'long',
  timeStyle: 'long',
}).format(now);
const runId = `${Date.now()}-${randomUUID().slice(0, 8)}`;
const marker = `TEST-HC-${runId}`;
const categoryName = `${marker}-CATEGORY`;
const productName = `${marker}-PRODUCT`;
const productSku = `${marker}-SKU`;
const results = [];

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isSuccessEnvelope = (json) =>
  isObject(json) && json.status === 'success' && typeof json.message === 'string';
const isErrorEnvelope = (json) =>
  isObject(json) && json.status === 'error' && typeof json.message === 'string';

async function request({ name, method, path, token, body, expectedStatus, validateJson }) {
  const startedAt = performance.now();
  let statusCode = null;
  let json = null;
  let jsonValid = false;
  let errorMessage = '';

  try {
    const response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    statusCode = response.status;
    try {
      json = await response.json();
      jsonValid = validateJson(json);
    } catch {
      jsonValid = false;
      errorMessage = 'Respons bukan JSON valid atau tidak sesuai format endpoint.';
    }
    if (statusCode !== expectedStatus) {
      errorMessage = `Status diharapkan ${expectedStatus}, diterima ${statusCode}.`;
    }
  } catch (error) {
    errorMessage = error.name === 'TimeoutError' || error.name === 'AbortError'
      ? `Request melewati batas ${REQUEST_TIMEOUT_MS} ms.`
      : `Request gagal: ${error.message}`;
  }

  const durationMs = Math.round(performance.now() - startedAt);
  const passed = statusCode === expectedStatus && durationMs < REQUEST_TIMEOUT_MS && jsonValid;
  if (!passed && !errorMessage) errorMessage = 'Status, waktu, atau format JSON tidak memenuhi kriteria.';

  const result = {
    name,
    method,
    path,
    statusCode,
    durationMs,
    jsonValid,
    passed,
    errorMessage,
    json,
  };
  results.push(result);
  console.log(
    `${passed ? 'LULUS' : 'GAGAL'} ${name}: ${method} ${path} | ` +
      `HTTP ${statusCode ?? '—'} | ${durationMs} ms | JSON ${jsonValid ? 'sesuai' : 'tidak sesuai'}`,
  );
  return result;
}

function validId(json) {
  return isSuccessEnvelope(json) && isObject(json.data) && typeof json.data.id === 'string';
}

async function findOwnedRecords(token, state) {
  if (!state.productId) {
    const result = await request({
      name: 'Cari kembali produk uji untuk cleanup',
      method: 'GET',
      path: `/api/v1/products?search=${encodeURIComponent(productName)}&limit=100`,
      token,
      expectedStatus: 200,
      validateJson: (json) =>
        isSuccessEnvelope(json) &&
        Array.isArray(json.data) &&
        isObject(json.pagination),
    });
    const product = Array.isArray(result.json?.data)
      ? result.json.data.find((item) => item.name === productName && item.sku === productSku)
      : null;
    if (product && typeof product.id === 'string') state.productId = product.id;
  }

  if (!state.categoryId) {
    const result = await request({
      name: 'Cari kembali kategori uji untuk cleanup',
      method: 'GET',
      path: '/api/v1/categories',
      token,
      expectedStatus: 200,
      validateJson: (json) => isSuccessEnvelope(json) && Array.isArray(json.data),
    });
    const category = Array.isArray(result.json?.data)
      ? result.json.data.find((item) => item.name === categoryName)
      : null;
    if (category && typeof category.id === 'string') state.categoryId = category.id;
  }
}

function escapeMarkdown(value) {
  return String(value).replaceAll('|', '\\|').replaceAll('\n', ' ');
}

async function writeReport(note) {
  const rows = results.map((result) => {
    const jsonText = result.jsonValid ? 'Sesuai' : 'Tidak';
    const outcome = result.passed ? 'Lulus' : 'Gagal';
    const status = result.statusCode === null ? 'Tidak ada respons' : `HTTP ${result.statusCode}`;
    const details = result.errorMessage ? ` (${escapeMarkdown(result.errorMessage)})` : '';
    return `| \`${result.method} ${result.path}\` | ${status} | ${result.durationMs} ms | ${jsonText} | ${outcome}${details} |`;
  });
  const content = [
    '# Hasil Health Check API Production',
    '',
    `- Target: ${BASE_URL}`,
    `- Tanggal uji: ${testDate}`,
    '- Batas waktu per request: kurang dari 5 detik',
    `- Hasil keseluruhan: ${results.length > 0 && results.every((result) => result.passed) ? 'Lulus' : 'Gagal atau belum lengkap'}`,
    '',
    '## Cakupan',
    '',
    'CRUD UMKM pada proyek ini berarti pengelolaan data katalog usaha: kategori (`/api/v1/categories`) dan produk (`/api/v1/products`). Pengujian membuat data dengan nama/SKU berawalan `TEST-HC-`, memperbarui dan menghapus hanya ID yang diperoleh dari pembuatan data tersebut. Tidak ada endpoint transaksi yang dipanggil dan tidak ada transaksi yang dibuat.',
    '',
    'Route hapus produk dan kategori menjalankan SQL `DELETE ... RETURNING`; operasi ini menghapus record secara fisik, bukan menonaktifkannya.',
    '',
    '## Hasil per request',
    '',
    '| Endpoint | Status | Waktu respons | JSON sesuai format | Lulus/Gagal |',
    '|---|---:|---:|---|---|',
    ...(rows.length ? rows : ['| — | Belum diuji | — | — | Belum dijalankan |']),
    '',
    '## Catatan',
    '',
    note,
    '',
    'Skrip tidak menulis email, password, token, maupun isi kredensial ke laporan atau output terminal.',
    '',
  ].join('\n');
  await mkdir(dirname(REPORT_PATH), { recursive: true });
  await writeFile(REPORT_PATH, content, 'utf8');
}

async function run() {
  const email = process.env.TEST_EMAIL;
  const password = process.env.TEST_PASSWORD;
  if (!email || !password) {
    await writeReport('Belum dijalankan: TEST_EMAIL dan TEST_PASSWORD harus tersedia di environment. Tidak ada request yang dikirim.');
    console.error('Health check tidak dijalankan: TEST_EMAIL dan TEST_PASSWORD wajib diatur. Nilainya tidak dicetak.');
    process.exitCode = 2;
    return;
  }

  const owned = { categoryId: null, productId: null };
  let token = null;
  let ownerAuthenticated = false;
  try {
    await request({
      name: 'Health check',
      method: 'GET',
      path: '/api/v1/health',
      expectedStatus: 200,
      validateJson: (json) =>
        isObject(json) && json.status === 'ok' && json.db === 'up' && typeof json.timestamp === 'string',
    });

    await request({
      name: 'Token tidak ada',
      method: 'GET',
      path: '/api/v1/products',
      expectedStatus: 401,
      validateJson: isErrorEnvelope,
    });

    await request({
      name: 'Password salah',
      method: 'POST',
      path: '/api/v1/auth/login',
      body: { email, password: `InvalidHealthCheckPassword-${randomUUID()}` },
      expectedStatus: 401,
      validateJson: isErrorEnvelope,
    });

    const login = await request({
      name: 'Login',
      method: 'POST',
      path: '/api/v1/auth/login',
      body: { email, password },
      expectedStatus: 200,
      validateJson: (json) =>
        isSuccessEnvelope(json) &&
        typeof json.token === 'string' &&
        isObject(json.user) &&
        typeof json.user.role === 'string',
    });
    token = typeof login.json?.token === 'string' ? login.json.token : null;
    const isOwner = login.json?.user?.role === 'owner';
    ownerAuthenticated = Boolean(token && isOwner);
    if (!isOwner && token) {
      login.passed = false;
      login.errorMessage = 'Akun harus memiliki role owner untuk menguji dashboard summary dan mutasi katalog.';
    }

    if (token && isOwner) {
      await request({
        name: 'Dashboard summary',
        method: 'GET',
        path: '/api/v1/dashboard/summary',
        token,
        expectedStatus: 200,
        validateJson: (json) => isSuccessEnvelope(json) && isObject(json.data),
      });
      await request({
        name: 'Dashboard stats',
        method: 'GET',
        path: '/api/v1/dashboard/stats',
        token,
        expectedStatus: 200,
        validateJson: (json) => isSuccessEnvelope(json) && isObject(json.data),
      });
      await request({
        name: 'Input produk tidak valid',
        method: 'POST',
        path: '/api/v1/products',
        token,
        body: { name: productName, selling_price: -1 },
        expectedStatus: 400,
        validateJson: isErrorEnvelope,
      });
      await request({
        name: 'ID produk dengan format tidak valid',
        method: 'GET',
        path: '/api/v1/products/not-a-uuid',
        token,
        expectedStatus: 400,
        validateJson: isErrorEnvelope,
      });
      await request({
        name: 'ID produk tidak ditemukan',
        method: 'GET',
        path: `/api/v1/products/${randomUUID()}`,
        token,
        expectedStatus: 404,
        validateJson: isErrorEnvelope,
      });

      const categoryCreate = await request({
        name: 'Buat kategori uji',
        method: 'POST',
        path: '/api/v1/categories',
        token,
        body: { name: categoryName },
        expectedStatus: 201,
        validateJson: validId,
      });
      if (categoryCreate.json?.data?.name === categoryName) {
        owned.categoryId = categoryCreate.json.data.id;
      }

      const categoryList = await request({
        name: 'Baca kategori uji',
        method: 'GET',
        path: '/api/v1/categories',
        token,
        expectedStatus: 200,
        validateJson: (json) =>
          isSuccessEnvelope(json) &&
          Array.isArray(json.data) &&
          json.data.some((item) => item.name === categoryName),
      });
      if (!categoryList.passed && categoryCreate.passed) {
        categoryList.errorMessage = 'Kategori uji yang baru dibuat tidak ditemukan pada daftar.';
      }

      const categoryUpdate = await request({
        name: 'Ubah kategori uji',
        method: 'PUT',
        path: `/api/v1/categories/${owned.categoryId ?? randomUUID()}`,
        token,
        body: { name: `${categoryName}-UPDATED` },
        expectedStatus: owned.categoryId ? 200 : 404,
        validateJson: (json) =>
          isSuccessEnvelope(json) &&
          isObject(json.data) &&
          json.data.name === `${categoryName}-UPDATED`,
      });
      if (categoryUpdate.passed) owned.categoryUpdatedName = `${categoryName}-UPDATED`;

      const productCreate = await request({
        name: 'Buat produk uji',
        method: 'POST',
        path: '/api/v1/products',
        token,
        body: {
          category_id: owned.categoryId,
          name: productName,
          sku: productSku,
          purchase_price: 1000,
          selling_price: 1500,
          stock: 7,
          unit: 'pcs',
          is_active: true,
          min_stock: 2,
        },
        expectedStatus: 201,
        validateJson: validId,
      });
      if (productCreate.json?.data?.name === productName && productCreate.json?.data?.sku === productSku) {
        owned.productId = productCreate.json.data.id;
      }

      await request({
        name: 'Baca daftar produk uji',
        method: 'GET',
        path: `/api/v1/products?search=${encodeURIComponent(productName)}&limit=100`,
        token,
        expectedStatus: 200,
        validateJson: (json) =>
          isSuccessEnvelope(json) &&
          Array.isArray(json.data) &&
          json.data.some((item) => item.name === productName && item.sku === productSku) &&
          isObject(json.pagination),
      });

      await request({
        name: 'Baca detail produk uji',
        method: 'GET',
        path: `/api/v1/products/${owned.productId ?? randomUUID()}`,
        token,
        expectedStatus: owned.productId ? 200 : 404,
        validateJson: (json) => isSuccessEnvelope(json) && isObject(json.data),
      });

      await request({
        name: 'Ubah produk uji',
        method: 'PUT',
        path: `/api/v1/products/${owned.productId ?? randomUUID()}`,
        token,
        body: { name: `${productName}-UPDATED`, stock: 8 },
        expectedStatus: owned.productId ? 200 : 404,
        validateJson: (json) =>
          isSuccessEnvelope(json) &&
          isObject(json.data) &&
          json.data.name === `${productName}-UPDATED` &&
          json.data.stock === 8,
      });

      await findOwnedRecords(token, owned);
    }
  } finally {
    if (token && owned.productId) {
      await request({
        name: 'Hapus produk uji (cleanup)',
        method: 'DELETE',
        path: `/api/v1/products/${owned.productId}`,
        token,
        expectedStatus: 200,
        validateJson: isSuccessEnvelope,
      });
      await request({
        name: 'Verifikasi produk uji terhapus',
        method: 'GET',
        path: `/api/v1/products/${owned.productId}`,
        token,
        expectedStatus: 404,
        validateJson: isErrorEnvelope,
      });
    }
    if (token && owned.categoryId) {
      await request({
        name: 'Hapus kategori uji (cleanup)',
        method: 'DELETE',
        path: `/api/v1/categories/${owned.categoryId}`,
        token,
        expectedStatus: 200,
        validateJson: isSuccessEnvelope,
      });
      await request({
        name: 'Verifikasi kategori uji terhapus',
        method: 'GET',
        path: '/api/v1/categories',
        token,
        expectedStatus: 200,
        validateJson: (json) =>
          isSuccessEnvelope(json) &&
          Array.isArray(json.data) &&
          !json.data.some((item) => item.id === owned.categoryId),
      });
    }

    const failed = results.filter((result) => !result.passed).length;
    const skipped = !ownerAuthenticated
      ? 'Login owner tidak berhasil; request dashboard dan CRUD katalog dilewati.'
      : '';
    const cleanupWarning =
      (owned.productId || owned.categoryId) &&
      results.some((result) => result.name.includes('(cleanup)') && !result.passed)
        ? 'PERHATIAN: setidaknya satu request cleanup gagal. Periksa hanya record dengan marker unik yang tercantum di source skrip sebelum pembersihan manual.'
        : '';
    const note = [
      skipped,
      `Request gagal: ${failed} dari ${results.length}.`,
      cleanupWarning,
    ]
      .filter(Boolean)
      .join(' ');
    await writeReport(note);
    if (failed > 0) process.exitCode = 1;
  }
}

await run();
