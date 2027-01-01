// Uji galat terkendali: memanggil endpoint nyata dengan database yang dibuat gagal.
// Tidak membuka koneksi database dan menolak dijalankan pada production.
import '../src/instrument.js';

if (process.env.NODE_ENV === 'production') {
  throw new Error('sentryTest.js tidak boleh dijalankan pada production');
}
if (!process.env.SENTRY_DSN) {
  throw new Error('SENTRY_DSN belum diisi');
}

const { default: jwt } = await import('jsonwebtoken');
const { default: pool } = await import('../src/config/db.js');
const { default: app } = await import('../src/app.js');

pool.query = async (sql) => {
  if (sql.includes('revoked_tokens')) return { rowCount: 0, rows: [] };
  throw new Error('Uji terkendali T71: query kategori sengaja digagalkan');
};

const server = app.listen(0);
const token = jwt.sign(
  { id: '00000000-0000-4000-8000-000000000000', role: 'owner', jti: 'uji-t71' },
  process.env.JWT_SECRET,
  { algorithm: 'HS256', expiresIn: '5m' },
);
const response = await fetch(`http://127.0.0.1:${server.address().port}/api/v1/categories`, {
  headers: { Authorization: `Bearer ${token}` },
});
console.log('Status HTTP:', response.status, await response.text());
server.close();
await pool.end();
