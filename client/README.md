# Client

Frontend Maduraa menggunakan React, TypeScript, dan Vite.

## Struktur

- `src/` — halaman, komponen, layanan, dan integrasi frontend.
- `public/` — aset statis yang disalin Vite ke hasil build.
- `index.html` — dokumen utama aplikasi.
- `.env.example` — contoh konfigurasi Supabase untuk frontend.

Perintah npm dijalankan dari root repository. Salin `client/.env.example` ke `.env` di root untuk konfigurasi lokal. Jalankan `npm run dev` untuk mode pengembangan dan `npm run build` untuk membuat build produksi.

## Deploy frontend ke Vercel

Konfigurasi `vercel.json` di root repository sudah menetapkan Vite, perintah build, output `client/dist`, dan fallback route untuk React Router.

1. Import repository GitHub ke Vercel dan pilih branch `main` sebagai Production Branch.
2. Biarkan Root Directory pada root repository (bukan `client/`).
3. Tambahkan environment variables untuk Production:
   - `VITE_AUTH_MODE=backend`
   - `VITE_API_URL=https://maduraa-server.vercel.app/api/v1`
4. Merge PR ke `main`. Vercel akan membuat production deployment otomatis jika Git deployment diaktifkan. Jika project belum terhubung ke Git, deploy dari root repository dengan `vercel --prod`.

`VITE_*` adalah konfigurasi publik yang masuk ke bundle browser. Jangan pernah memasukkan `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, atau kredensial database sebagai `VITE_*`. Backend Vercel tetap project terpisah dengan Root Directory `server`; pastikan `CLIENT_URL` backend mencantumkan domain frontend production yang sebenarnya.
