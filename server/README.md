# Server

Backend Maduraa berbasis Node.js dan Express.

## Struktur

- `src/app.js` — konfigurasi Express, middleware, dan route.
- `src/server.js` — memuat environment dan menjalankan HTTP server.
- `src/routes/` — definisi endpoint API.
- `src/controllers/` — logika penanganan request.
- `src/middlewares/` — middleware Express.
- `.env.example` — contoh variabel lingkungan backend.

## Menjalankan

Salin `.env.example` menjadi `.env` di direktori `server/`, lalu isi `DATABASE_URL`, `JWT_SECRET`, dan variabel backend lain yang diperlukan. `JWT_SECRET` wajib berupa nilai rahasia unik minimal 32 karakter; gunakan secret acak dari environment/deployment secret manager. Jangan gunakan file env backend di frontend. `NODE_ENV` wajib ditetapkan; aplikasi gagal start jika variabel ini tidak ada. Gunakan `development` untuk pengembangan lokal dan `production` untuk deployment.
`DATABASE_SSL` aktif secara default. Di production TLS wajib aktif dan verifikasi sertifikat wajib digunakan; `DATABASE_CA` dapat berisi CA khusus bila diperlukan. Verifikasi TLS relaxed hanya digunakan di development. Nonaktifkan `DATABASE_SSL` hanya untuk database lokal yang tidak memakai TLS.
`CLIENT_URL` berisi satu atau beberapa origin frontend yang diizinkan CORS, dipisahkan koma (contoh: `http://localhost:5173,https://domain-fe.com`). Request tanpa header `Origin` tetap dapat digunakan oleh curl/Postman.

```bash
npm install
npm run dev
```

Gunakan `npm start` untuk menjalankan tanpa mode watch. Jangan commit file `.env` atau credential nyata.

Akun tidak dapat mendaftar sendiri. Buat akun `owner` dan `cashier` melalui `npm run db:seed-users`; skrip membaca `OWNER_EMAIL`, `OWNER_PASSWORD`, `CASHIER_EMAIL`, dan `CASHIER_PASSWORD` dari `server/.env`. Akun yang sudah ada tidak diubah. Gunakan `npm run db:seed-users -- --reset-password` hanya jika memang ingin mengganti password akun yang ada. Endpoint mutasi katalog serta `/dashboard/summary` dan laporan memerlukan role `owner`; `/dashboard/stats` dapat dibaca oleh `owner` dan `cashier`.

Sebelum menggunakan logout JWT, siapkan tabel revokasi token dengan `npm run db:create-revoked-tokens` atau terapkan definisi `revoked_tokens` di `docs/database_schema.sql`. Login dibatasi hingga 10 percobaan gagal dari IP yang sama dalam 15 menit; percobaan login yang berhasil tidak dihitung.

Jalankan unit test autentikasi dengan `npm test`.

## Kualitas kode

```bash
npm run lint
npm run lint:fix
npm run format
npm run format:check
```
