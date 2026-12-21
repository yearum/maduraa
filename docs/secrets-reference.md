# Secrets Reference

Never commit real credentials.

| Variable | Location | Purpose | Required |
|---|---|---|---|
| VITE_SUPABASE_URL | `.env.local` (repository root) | Supabase project URL used by the frontend | Frontend |
| VITE_SUPABASE_ANON_KEY | `.env.local` (repository root) | Supabase publishable/anon key used by the frontend | Frontend |
| NODE_ENV | `server/.env` / Vercel | Backend runtime environment (`production` di Vercel) | Ya |
| DATABASE_URL | `server/.env` / Vercel | PostgreSQL connection URI (runtime Vercel: transaction pooler port 6543; migrasi: direct/session pooler port 5432) | Ya |
| JWT_SECRET | `server/.env` / Vercel | Secret untuk menandatangani JWT, minimal 32 karakter | Ya |
| CLIENT_URL | `server/.env` / Vercel | Satu atau beberapa origin frontend HTTPS untuk whitelist CORS, dipisahkan koma | Ya di production |
| SUPABASE_URL | `server/.env` / Vercel | URL project Supabase untuk penyimpanan gambar produk | Ya untuk fitur upload |
| SUPABASE_SERVICE_ROLE_KEY | `server/.env` / Vercel | Service role key Supabase (server-side) | Ya untuk fitur upload |
| SUPABASE_STORAGE_BUCKET | `server/.env` / Vercel | Nama bucket penyimpanan gambar (default `product-images`) | Opsional |
| DATABASE_SSL | `server/.env` / Vercel | Aktifkan TLS database (default aktif; production wajib) | Opsional |
| DATABASE_CA | `server/.env` / Vercel | CA khusus (PEM) bila diperlukan koneksi SSL | Opsional |
| DB_POOL_MAX | `server/.env` / Vercel | Ukuran maksimum pool PostgreSQL (disarankan 3–5 di Vercel) | Opsional |
| DB_IDLE_TIMEOUT_MILLIS | `server/.env` / Vercel | Timeout idle koneksi pool (default 30000) | Opsional |
| DB_CONNECTION_TIMEOUT_MILLIS | `server/.env` / Vercel | Timeout membuka koneksi (default 5000) | Opsional |
| DB_STATEMENT_TIMEOUT | `server/.env` / Vercel | Timeout statement PostgreSQL (default 15000) | Opsional |
| DB_QUERY_TIMEOUT | `server/.env` / Vercel | Timeout query pg (default 20000) | Opsional |
| PORT | `server/.env` | Port server lokal (`npm start`/`npm run dev`); tidak dipakai di Vercel | Development |
| OWNER_EMAIL dan OWNER_PASSWORD | `server/.env` | Akun owner untuk `npm run db:seed-users` | Hanya seeding |
| CASHIER_EMAIL dan CASHIER_PASSWORD | `server/.env` | Akun cashier untuk `npm run db:seed-users` | Hanya seeding |

Use the root `.env.example` for frontend variables and `server/.env.example` for backend variables. Copy them to `.env.local` and `server/.env` respectively. Never put backend secrets in frontend environment files or commit real credentials.
