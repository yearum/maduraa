# Deploy Backend ke Vercel Serverless

Backend Maduraa berjalan sebagai Vercel Function terpisah dari project frontend.

- Production: `https://maduraa-server.vercel.app`
- Root Directory project Vercel: `server`
- Runtime: Node.js 22 (`server/package.json` bagian `engines`)
- Entry function: `server/api/index.js` (default export `app` dari `server/src/app.js`)
- Rewrite: semua path diarahkan ke `/api` (`server/vercel.json`), sehingga route Express seperti `/api/v1/health` tetap dapat diakses
- `server/src/server.js` hanya dipakai untuk pengembangan lokal (`npm start` / `npm run dev`) dan tidak diimpor oleh handler Vercel

## Environment variables

Atur variabel berikut di dashboard Vercel (Project Settings → Environment Variables). Jangan menyimpan nilai rahasia di repository.

| Variabel | Wajib | Keterangan |
| --- | --- | --- |
| `NODE_ENV` | Ya | Isi `production` untuk deployment production. |
| `DATABASE_URL` | Ya | Connection string PostgreSQL Supabase. Untuk runtime Vercel gunakan **transaction pooler (port 6543)**. |
| `JWT_SECRET` | Ya | String acak minimal 32 karakter untuk menandatangani JWT. |
| `CLIENT_URL` | Ya | Satu atau beberapa origin frontend HTTPS, dipisahkan koma, tanpa wildcard, localhost, atau garis miring di akhir. |
| `SUPABASE_URL` | Ya untuk upload gambar | URL project Supabase untuk penyimpanan gambar produk. |
| `SUPABASE_SERVICE_ROLE_KEY` | Ya untuk upload gambar | Service role key Supabase (server-side saja). |
| `SUPABASE_STORAGE_BUCKET` | Opsional | Default `product-images`. |
| `DATABASE_SSL` | Opsional | Aktif secara default. Di production TLS wajib aktif dengan verifikasi sertifikat. |
| `DATABASE_CA` | Opsional | Sertifikat CA (PEM) bila koneksi database memerlukan CA khusus. File `server/certs/` tidak ikut ter-deploy (di-ignore git). |
| `DB_POOL_MAX` | Opsional | Disarankan **3–5** untuk Vercel Serverless agar jumlah koneksi per instance tidak menghabiskan kuota koneksi Supabase. |
| `DB_IDLE_TIMEOUT_MILLIS` | Opsional | Default `30000`. |
| `DB_CONNECTION_TIMEOUT_MILLIS` | Opsional | Default `5000`. |
| `DB_STATEMENT_TIMEOUT` | Opsional | Default `15000`. |
| `DB_QUERY_TIMEOUT` | Opsional | Default `20000`. |
| `OWNER_EMAIL` dan `OWNER_PASSWORD` | Hanya seeding | Dipakai `npm run db:seed-users` untuk membuat akun owner. |
| `CASHIER_EMAIL` dan `CASHIER_PASSWORD` | Hanya seeding | Dipakai `npm run db:seed-users` untuk membuat akun cashier. |

Catatan:

- `PORT` tidak diperlukan di Vercel; variabel ini hanya dipakai `server/src/server.js` saat lokal.
- Aplikasi gagal start (semua request 500) bila `NODE_ENV`, `DATABASE_URL`, `JWT_SECRET`, atau `CLIENT_URL` (di production) tidak valid.
- Pastikan `CLIENT_URL` tidak lagi berisi origin Render lama.

## Database dan koneksi

- `server/src/config/db.js` membuat satu `pg.Pool` per instance function (bukan per request) dengan SSL production `rejectUnauthorized: true`.
- Tidak ada prepared statement bernama di kode, sehingga aman digunakan dengan transaction pooler.
- **Runtime Vercel**: gunakan connection string **transaction pooler Supabase (port 6543)** dan set `DB_POOL_MAX=3-5`.
- **Migrasi/DDL**: gunakan koneksi langsung Supabase atau **session pooler (port 5432)**, bukan transaction pooler, karena script migrasi berisi DDL multi-statement dan advisory lock transaksi.
- Jika jaringan lokal tidak mendukung IPv6, gunakan session pooler (port 5432) untuk menjalankan migrasi, karena koneksi langsung Supabase hanya IPv6.

## Urutan migrasi production

Jalankan migrasi secara manual dan berurutan dari direktori `server/`, sebelum deploy versi backend yang membutuhkannya. Migrasi tidak dijalankan otomatis oleh proses deploy.

Prasyarat: tabel `public.profiles` sudah ada sesuai baseline `docs/database_schema.sql`.

1. `npm run db:create-categories`
2. `npm run db:create-products`
3. `npm run db:add-product-sku-active-min-stock`
4. `npm run db:add-store-profile`
5. `npm run db:create-revoked-tokens`
6. `npm run db:add-query-performance-indexes`
7. `npm run db:seed-users` (sekali; butuh `OWNER_*` dan `CASHIER_*`)
8. `npm run db:seed-products` (opsional; data contoh)

Catatan migrasi:

- Semua script bersifat aditif dan idempotent (`IF NOT EXISTS` / pengecekan constraint dan data).
- Kolom legacy `products.price`, `products.category`, dan `products.description` tetap dipertahankan dan tidak diubah oleh migrasi.
- Script mengimpor `server/src/config/db.js` yang memvalidasi env. Minimal siapkan `NODE_ENV`, `DATABASE_URL`, dan `JWT_SECRET` (≥32 karakter); jika `NODE_ENV=production` juga wajib `CLIENT_URL` HTTPS. Untuk menjalankan dari lokal, `NODE_ENV=development` dengan `DATABASE_URL` mengarah ke koneksi langsung/session pooler (5432) sudah cukup.
- Script mengatur `process.exitCode = 1` saat gagal dan menutup pool di `finally`, sehingga kegagalan tidak terlihat sukses.
- Alternatif DDL: terapkan `docs/database_schema.sql` melalui Supabase SQL Editor setelah review; `seedUsers` tetap dijalankan via Node karena membutuhkan bcrypt.

## Langkah deploy

1. Pastikan seluruh environment variable wajib sudah diisi di dashboard Vercel untuk environment Production.
2. Jalankan verifikasi lokal dari `server/`:
   ```bash
   npm ci
   npm run lint
   npm test
   ```
3. Deploy ke Vercel:
   - Project Vercel terpisah dengan Root Directory `server`, Node.js 22.x.
   - `server/vercel.json` saat ini memiliki `git.deploymentEnabled: false`, sehingga push ke Git tidak otomatis deploy. Deploy manual dari `server/` dengan `vercel --prod`, atau aktifkan kembali Git deployment bila auto-deploy diinginkan.
4. Pastikan migrasi production yang relevan sudah dijalankan sebelum trafik diarahkan ke versi backend baru.

## Health check

```bash
curl https://maduraa-server.vercel.app/api/v1/health
```

Respons sehat (`200`):

```json
{ "status": "ok", "db": "up", "timestamp": "..." }
```

Jika database gagal atau timeout 3 detik, endpoint mengembalikan `503` dengan `{ "status": "error", "db": "down", "timestamp": "..." }`.

## Rollback

- **Kode**: gunakan Vercel Instant Rollback ke deployment sebelumnya melalui dashboard Vercel atau `vercel rollback <url-deployment>`. Tidak perlu mengubah database.
- **Environment variable**: kembalikan nilai env sebelumnya di dashboard Vercel lalu redeploy bila diperlukan.
- **Database**: semua migrasi bersifat aditif dan tidak menghapus data. Tidak ada script down migration. Jika benar-benar harus membatalkan kolom/index baru, lakukan SQL manual setelah backup dan review; jangan menghapus kolom legacy `products.price`, `products.category`, atau `products.description`.

## Troubleshooting

- **500 di semua endpoint**: cek `NODE_ENV`, `DATABASE_URL`, `JWT_SECRET` (≥32 karakter), dan `CLIENT_URL` HTTPS di production.
- **CORS ditolak**: pastikan origin frontend persis ada di `CLIENT_URL` (HTTPS, tanpa wildcard, tanpa trailing slash).
- **Gagal koneksi TLS**: pastikan `DATABASE_SSL` tidak dimatikan di production dan isi `DATABASE_CA` bila Supabase memerlukan CA khusus.
- **Upload gambar gagal (502)**: pastikan `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, dan `SUPABASE_STORAGE_BUCKET` terisi.
- **Koneksi database habis**: turunkan `DB_POOL_MAX` (3–5) dan pastikan runtime memakai transaction pooler port 6543.
