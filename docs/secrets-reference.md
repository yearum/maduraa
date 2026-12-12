# Secrets & Environment Variables Reference

Dokumen ini merinci seluruh variabel lingkungan (*environment variables*) yang digunakan oleh aplikasi Sistem Pencatatan Omzet Toko Madura tanpa mencantumkan nilai rahasia nyata.

## 1. Backend Server (`server/.env`)

Seluruh 14 variabel berikut mengacu pada `server/.env.example`, divalidasi oleh `server/src/config/env.js`, dan digunakan oleh skrip seed `server/src/database/seedUsers.js`:

| Variabel | Wajib | Default | Keterangan |
| :--- | :---: | :---: | :--- |
| `PORT` | Tidak | `5000` | Port server Express |
| `JWT_SECRET` | **Ya** | — | Kunci penandatangan token JWT (minimal 32 karakter acak) |
| `DATABASE_URL` | **Ya** | — | Connection string PostgreSQL Supabase |
| `DATABASE_SSL` | Tidak | `true` | Mengaktifkan koneksi TLS ke database |
| `DATABASE_CA` | Opsional | — | Sertifikat CA PEM untuk verifikasi TLS di production |
| `CLIENT_URL` | Tidak | `http://localhost:5173` | Origin frontend yang diizinkan CORS (pisahkan dengan koma) |
| `NODE_ENV` | **Ya** | — | Mode runtime (`development`, `test`, atau `production`) |
| `OWNER_EMAIL` | **Ya** (seed) | — | Email akun Owner untuk skrip `seedUsers.js` |
| `OWNER_PASSWORD` | **Ya** (seed) | — | Kata sandi akun Owner untuk skrip `seedUsers.js` |
| `CASHIER_EMAIL` | **Ya** (seed) | — | Email akun Kasir untuk skrip `seedUsers.js` |
| `CASHIER_PASSWORD` | **Ya** (seed) | — | Kata sandi akun Kasir untuk skrip `seedUsers.js` |
| `SUPABASE_URL` | **Ya** (storage) | — | URL proyek Supabase untuk layanan Storage |
| `SUPABASE_SERVICE_ROLE_KEY` | **Ya** (storage) | — | Kunci Service Role Supabase (khusus backend server) |
| `SUPABASE_STORAGE_BUCKET` | Tidak | `product-images` | Nama bucket penyimpanan foto produk |

## 2. Frontend Client (`client/.env`)

Variabel publik berikut digunakan oleh aplikasi frontend Vite dan tidak disertakan di server:

| Variabel | Wajib | Keterangan |
| :--- | :---: | :--- |
| `VITE_SUPABASE_URL` | **Ya** | URL proyek Supabase untuk akses klien |
| `VITE_SUPABASE_ANON_KEY` | **Ya** | Public anon key Supabase (aman diekspos di sisi klien dengan pembatasan RLS) |

## Aturan Keamanan
- Jangan pernah melakukan `git commit` pada berkas `.env` maupun sertifikat privat.
- Simpan seluruh nilai rahasia hanya di berkas `.env` lokal atau panel *Environment Variables* pada Render dan Vercel.