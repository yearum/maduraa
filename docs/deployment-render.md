# Deploy Backend ke Render

Konfigurasi Web Service Render:

| Pengaturan | Nilai |
| --- | --- |
| Root Directory | `server` |
| Build Command | `npm ci` |
| Start Command | `npm start` |
| Health Check Path | `/api/v1/health` |
| Region | Singapore |
| Branch | `backend` |

## Environment variables

Tambahkan nama variabel berikut di pengaturan Environment Render. Isi nilainya di dashboard Render, jangan simpan nilai rahasia di repository.

- `NODE_ENV`
- `DATABASE_URL`
- `JWT_SECRET`
- `CLIENT_URL`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_STORAGE_BUCKET`
- `DATABASE_CA` (opsional, jika koneksi memerlukan CA khusus)
- `OWNER_EMAIL` dan `OWNER_PASSWORD` (untuk seeding akun owner)
- `CASHIER_EMAIL` dan `CASHIER_PASSWORD` (untuk seeding akun cashier)

`CLIENT_URL` wajib diisi sebelum deploy production dengan origin frontend berformat HTTPS, tanpa wildcard atau localhost, dan tanpa garis miring di akhir. Jika ada beberapa origin, pisahkan dengan koma.

Untuk `DATABASE_URL`, gunakan connection string pooler Supabase yang sesuai untuk koneksi dari Render.

## Migrasi production

Jalankan migrasi secara manual dan berurutan dari direktori `server/`, sebelum deploy versi backend yang membutuhkannya:

1. `npm run db:create-revoked-tokens`
2. `npm run db:add-store-profile`
3. `npm run db:seed-users`

Pastikan environment untuk database dan akun seed sudah tersedia saat menjalankan perintah tersebut. Migrasi tidak dijalankan otomatis oleh proses deploy.

## Health check dan free tier

`GET /api/v1/health` memeriksa koneksi database dengan `SELECT 1` dan timeout 3 detik. Saat ada trafik yang memanggil health check, query database membantu menjaga Supabase tetap aktif.

Pada Render free tier, service tidur setelah sekitar 15 menit tanpa trafik dan biasanya memerlukan sekitar 30–50 detik untuk bangun saat request berikutnya.
