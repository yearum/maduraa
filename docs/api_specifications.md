# Spesifikasi API Maduraa

Dokumen ini dicocokkan dengan route dan controller backend saat ini. Base URL lokal: http://localhost:5000; prefix: /api/v1. Ada 23 route aplikasi: health (1), auth (3), categories (4), profile (2), products (7), transactions (3), dashboard (2), reports (1). OPTIONS untuk CORS bukan route aplikasi.

## Konvensi

- JSON untuk body dan response, kecuali upload gambar (multipart/form-data).
- Route terproteksi memakai Authorization: Bearer <token>. Token diterbitkan backend sendiri.
- Response galat umum: {"status":"error","message":"..."}; error internal berstatus 500 disamarkan sebagai "Terjadi kesalahan pada server".
- Parameter UUID harus valid. Body JSON maksimum 1 MB.
- Contoh memakai placeholder, bukan kredensial nyata.
- Error umum route terproteksi: 401 token hilang/tidak valid/kedaluwarsa/dicabut; 403 role ditolak. Route dengan validasi/lookup memiliki galat tambahan yang dicantumkan.

Contoh JSON galat menurut status (pesan dapat berbeda sesuai validasi/route):

- 400: {"status":"error","message":"limit maksimal 100"}
- 401: {"status":"error","message":"Token tidak valid atau kedaluwarsa!"}
- 403: {"status":"error","message":"Akses tidak diizinkan"}
- 404: {"status":"error","message":"Produk tidak ditemukan"}
- 409: {"status":"error","message":"SKU sudah digunakan"}
- 413: {"status":"error","message":"Ukuran gambar maksimal 2 MB"}
- 429: {"status":"error","message":"Terlalu banyak percobaan login. Silakan coba lagi nanti."}
- 500: {"status":"error","message":"Terjadi kesalahan pada server"}
- 502: {"status":"error","message":"Layanan penyimpanan gambar tidak tersedia"}
- 503 health check: {"status":"error","db":"down","timestamp":"<ISO-8601>"}

## Health

### GET /api/v1/health

- Akses/role: publik.
- Headers: tidak wajib; tidak memakai Authorization.
- Path/query: tidak ada.
- Request body: tidak ada.
- Response sukses (200): {"status":"ok","db":"up","timestamp":"<ISO-8601>"}.
- Response galat (503): {"status":"error","db":"down","timestamp":"<ISO-8601>"}.

## Auth

### POST /api/v1/auth/login

- Akses/role: publik.
- Headers: Content-Type: application/json.
- Path/query: tidak ada.
- Request body: {"email":"owner@example.test","password":"<password>"}.
- Response sukses (200): {"status":"success","message":"Login berhasil","token":"<jwt>","user":{"id":"<uuid>","name":"Pemilik","email":"owner@example.test","role":"owner"}}. JWT memiliki klaim id, email, role, iat, exp, jti.
- Response galat: 400 email/password tidak valid; 401 kredensial salah; 429 batas percobaan login; 500 kegagalan server. Contoh 401: {"status":"error","message":"Email atau password salah"}.

### GET /api/v1/auth/me

- Akses/role: owner atau cashier dengan JWT valid.
- Headers: Authorization: Bearer <token>.
- Path/query: tidak ada.
- Request body: tidak ada.
- Response sukses (200): {"status":"success","message":"Profil pengguna berhasil diambil","user":{"id":"<uuid>","email":"owner@example.test","role":"owner","iat":0,"exp":0,"jti":"<uuid>"}}
- Response galat: 401 token tidak ada/tidak valid/kedaluwarsa/dicabut; 500 kegagalan pemeriksaan token. Contoh 401: {"status":"error","message":"Token tidak valid atau kedaluwarsa!"}.

### POST /api/v1/auth/logout

- Akses/role: owner atau cashier dengan JWT valid.
- Headers: Authorization: Bearer <token>.
- Path/query: tidak ada.
- Request body: tidak ada.
- Response sukses (200): {"status":"success","message":"Logout berhasil"}.
- Response galat: 401 token tidak ada/tidak valid/kedaluwarsa/dicabut; 500 pencabutan token gagal. Contoh 500: {"status":"error","message":"Logout gagal diproses"}.

## Profile

### GET /api/v1/profile

- Akses/role: owner dan cashier.
- Headers: Authorization: Bearer <token>.
- Path/query: tidak ada.
- Request body: tidak ada.
- Response sukses (200): {"status":"success","message":"Profil warung berhasil diambil","data":{"id":"<uuid>","owner_name":"Pemilik","email":"owner@example.test","role":"owner","store_name":"Warung Maduraa","whatsapp_number":null}}. Untuk cashier, store_name dan whatsapp_number dibaca dari profil owner paling awal.
- Response galat: 401 autentikasi gagal; 403 role token tidak dikenal; 404 profil pengguna atau profil owner tidak ditemukan; 500 kegagalan server. Contoh 404: {"status":"error","message":"Profil pengguna tidak ditemukan"}.

### PUT /api/v1/profile

- Akses/role: owner saja.
- Headers: Authorization: Bearer <token>; Content-Type: application/json.
- Path/query: tidak ada.
- Request body: owner_name dan store_name wajib string 1–100 karakter; whatsapp_number boleh null/string kosong atau format 08 + 8–13 digit / 628 + 8–12 digit. Contoh: {"owner_name":"Pemilik","store_name":"Warung Maduraa","whatsapp_number":"081234567890"}.
- Response sukses (200): {"status":"success","message":"Profil warung berhasil diperbarui","data":{"id":"<uuid>","owner_name":"Pemilik","email":"owner@example.test","role":"owner","store_name":"Warung Maduraa","whatsapp_number":"081234567890"}}.
- Response galat: 400 validasi field; 401 autentikasi gagal; 403 bukan owner; 404 profil owner tidak ditemukan; 500 kegagalan server. Contoh 400: {"status":"error","message":"owner_name wajib berupa teks 1-100 karakter"}.

## Categories

### GET /api/v1/categories

- Akses/role: owner dan cashier.
- Headers: Authorization: Bearer <token>.
- Path/query: tidak ada.
- Request body: tidak ada.
- Response sukses (200): {"status":"success","message":"Daftar kategori berhasil diambil","data":[{"id":"<uuid>","name":"Minuman","created_at":"<timestamp>"}]}.
- Response galat: 401 autentikasi gagal; 403 role token tidak dikenal; 500 kegagalan server. Contoh 401: {"status":"error","message":"Akses ditolak, token tidak ditemukan!"}.

### POST /api/v1/categories

- Akses/role: owner saja.
- Headers: Authorization: Bearer <token>; Content-Type: application/json.
- Path/query: tidak ada.
- Request body: {"name":"Minuman"}; name wajib string tidak kosong, maksimum 100 karakter setelah trim.
- Response sukses (201): {"status":"success","message":"Kategori berhasil ditambahkan","data":{"id":"<uuid>","name":"Minuman","created_at":"<timestamp>"}}.
- Response galat: 400 validasi; 401 autentikasi gagal; 403 bukan owner; 409 nama kategori duplikat tanpa membedakan kapital; 500 kegagalan server. Contoh 409: {"status":"error","message":"Kategori dengan nama tersebut sudah ada"}.

### PUT /api/v1/categories/:id

- Akses/role: owner saja.
- Headers: Authorization: Bearer <token>; Content-Type: application/json.
- Path/query: path id UUID; tidak ada query.
- Request body: {"name":"Minuman"}; aturan name sama dengan POST.
- Response sukses (200): {"status":"success","message":"Kategori berhasil diupdate","data":{"id":"<uuid>","name":"Minuman","created_at":"<timestamp>"}}.
- Response galat: 400 UUID/body tidak valid; 401 autentikasi gagal; 403 bukan owner; 404 kategori tidak ditemukan; 409 nama duplikat; 500 kegagalan server. Contoh 404: {"status":"error","message":"Kategori tidak ditemukan"}.

### DELETE /api/v1/categories/:id

- Akses/role: owner saja.
- Headers: Authorization: Bearer <token>.
- Path/query: path id UUID; tidak ada query.
- Request body: tidak ada.
- Response sukses (200): {"status":"success","message":"Kategori berhasil dihapus"}.
- Response galat: 400 UUID tidak valid; 401 autentikasi gagal; 403 bukan owner; 404 kategori tidak ditemukan; 500 kegagalan server. Contoh 404: {"status":"error","message":"Kategori tidak ditemukan"}.

## Products

### GET /api/v1/products

- Akses/role: owner dan cashier.
- Headers: Authorization: Bearer <token>.
- Path/query: page default 1; limit default 20, maksimum 100; search opsional teks maks 100 karakter; category_id UUID; status active|inactive; low_stock true|false.
- Request body: tidak ada.
- Response sukses (200): {"status":"success","message":"Daftar produk berhasil diambil","data":[{"id":"<uuid>","name":"Kopi","category_id":"<uuid>","category_name":"Minuman","purchase_price":"1000.00","selling_price":"1500.00","stock":10,"unit":"pcs","image_url":null,"sku":null,"is_active":true,"min_stock":5,"is_low_stock":false}],"pagination":{"page":1,"limit":20,"total":1,"totalPages":1}}. SELECT p.* juga memuat kolom tabel lainnya.
- Response galat: 400 query/page/limit tidak valid; 401 autentikasi gagal; 403 role token tidak dikenal; 500 kegagalan server. Contoh 400: {"status":"error","message":"limit maksimal 100"}.

### GET /api/v1/products/stats

- Akses/role: owner dan cashier.
- Headers: Authorization: Bearer <token>.
- Path/query: tidak ada.
- Request body: tidak ada.
- Response sukses (200): {"status":"success","message":"Statistik produk berhasil diambil","data":{"total_products":0,"low_stock_count":0,"out_of_stock_count":0,"inventory_value":0,"average_margin":0}}.
- Response galat: 401 autentikasi gagal; 403 role token tidak dikenal; 500 kegagalan server. Contoh 401: {"status":"error","message":"Token sudah dicabut. Silakan login kembali."}.

### GET /api/v1/products/:id

- Akses/role: owner dan cashier.
- Headers: Authorization: Bearer <token>.
- Path/query: path id UUID; tidak ada query.
- Request body: tidak ada.
- Response sukses (200): {"status":"success","message":"Detail produk berhasil diambil","data":{"id":"<uuid>","name":"Kopi","category_id":null,"category_name":null,"stock":10,"is_low_stock":false}}. Data aktual memuat seluruh kolom products.
- Response galat: 400 UUID tidak valid; 401 autentikasi gagal; 403 role token tidak dikenal; 404 produk tidak ditemukan; 500 kegagalan server. Contoh 404: {"status":"error","message":"Produk tidak ditemukan"}.

### POST /api/v1/products

- Akses/role: owner saja.
- Headers: Authorization: Bearer <token>; Content-Type: application/json.
- Path/query: tidak ada.
- Request body: name dan selling_price wajib; field opsional category_id, purchase_price, stock, unit, image_url, sku, is_active, min_stock. Angka non-negatif; category_id UUID/null; unit maksimal 20; sku maksimal 100; min_stock integer non-negatif; name maksimal 150.
- Response sukses (201): {"status":"success","message":"Produk berhasil ditambahkan","data":{"id":"<uuid>","name":"Kopi","category_id":null,"purchase_price":"0.00","selling_price":"1500.00","stock":0,"unit":"pcs","image_url":null,"sku":null,"is_active":true,"min_stock":5}}. Row aktual memuat seluruh kolom products.
- Response galat: 400 field/tipe/relasi kategori tidak valid atau field wajib hilang; 401 autentikasi gagal; 403 bukan owner; 409 SKU duplikat; 500 kegagalan server. Contoh 400: {"status":"error","message":"Field berikut wajib diisi: name, selling_price"}.

### PUT /api/v1/products/:id

- Akses/role: owner saja.
- Headers: Authorization: Bearer <token>; Content-Type: application/json.
- Path/query: path id UUID; tidak ada query.
- Request body: satu atau lebih field produk yang didukung POST; field kosong ditolak. Validasi field sama dengan POST kecuali name tidak wajib.
- Response sukses (200): {"status":"success","message":"Produk berhasil diupdate","data":{"id":"<uuid>","name":"Kopi","stock":10}}. Data aktual memuat row produk penuh.
- Response galat: 400 UUID/body/relasi kategori tidak valid, atau tidak ada field; 401 autentikasi gagal; 403 bukan owner; 404 produk tidak ditemukan; 409 SKU duplikat; 500 kegagalan server. Contoh 400: {"status":"error","message":"Minimal satu field produk harus dikirim"}.

### DELETE /api/v1/products/:id

- Akses/role: owner saja.
- Headers: Authorization: Bearer <token>.
- Path/query: path id UUID; tidak ada query.
- Request body: tidak ada.
- Response sukses (200): {"status":"success","message":"Produk berhasil dihapus"}.
- Response galat: 400 UUID tidak valid; 401 autentikasi gagal; 403 bukan owner; 404 produk tidak ditemukan; 500 kegagalan server. Contoh 404: {"status":"error","message":"Produk tidak ditemukan"}.

### POST /api/v1/products/:id/image

- Akses/role: owner saja.
- Headers: Authorization: Bearer <token>; Content-Type: multipart/form-data.
- Path/query: path id UUID; tidak ada query.
- Request body: satu file gambar pada field image; maksimal 2 MiB; signature harus JPG/JPEG atau PNG.
- Response sukses (200): {"status":"success","message":"Gambar produk berhasil diunggah","data":{"id":"<uuid>","name":"Kopi","image_url":"https://<project>.supabase.co/storage/v1/object/public/<bucket>/products/<uuid>.png"}}.
- Response galat: 400 UUID/request/file/format invalid; 401 autentikasi gagal; 403 bukan owner; 404 produk tidak ditemukan; 413 file di atas batas; 500 kegagalan proses/simpan; 502 storage tidak tersedia. Contoh 413: {"status":"error","message":"Ukuran gambar maksimal 2 MB"}.

## Transactions

### POST /api/v1/transactions

- Akses/role: owner dan cashier.
- Headers: Authorization: Bearer <token>; Content-Type: application/json.
- Path/query: tidak ada.
- Request body: {"items":[{"product_id":"<uuid>","quantity":2}]}; items berisi 1–100 item; product_id UUID dan quantity integer positif.
- Response sukses (201): {"status":"success","message":"Transaksi berhasil disimpan","data":{"transaction":{"id":"<uuid>","user_id":"<uuid>","total_amount":"3000.00","payment_method":null,"created_at":"<timestamp>"},"items":[{"product_id":"<uuid>","quantity":2,"price":1500,"subtotal":3000}]}}.
- Response galat: 400 input tidak valid atau stok tidak cukup; 401 autentikasi gagal; 403 role token tidak dikenal; 404 produk tidak ditemukan; 500 kegagalan server. Contoh 400: {"status":"error","message":"Transaksi harus memiliki 1–100 item"}.

### GET /api/v1/transactions

- Akses/role: owner dan cashier; keduanya membaca semua transaksi.
- Headers: Authorization: Bearer <token>.
- Path/query: page default 1; limit default 20, maksimum 100.
- Request body: tidak ada.
- Response sukses (200): {"status":"success","message":"Daftar transaksi berhasil diambil","data":{"transactions":[{"id":"<uuid>","user_id":"<uuid>","total_amount":"3000.00","payment_method":null,"created_at":"<timestamp>","items":[]}],"pagination":{"page":1,"limit":20,"total":1,"totalPages":1}}}.
- Response galat: 400 page/limit tidak valid; 401 autentikasi gagal; 403 role token tidak dikenal; 500 kegagalan server. Contoh 400: {"status":"error","message":"page harus berupa bilangan positif"}.

### GET /api/v1/transactions/:id

- Akses/role: owner dan cashier; keduanya membaca semua transaksi.
- Headers: Authorization: Bearer <token>.
- Path/query: path id UUID; tidak ada query.
- Request body: tidak ada.
- Response sukses (200): {"status":"success","message":"Detail transaksi berhasil diambil","data":{"id":"<uuid>","user_id":"<uuid>","total_amount":"3000.00","payment_method":null,"created_at":"<timestamp>","items":[{"id":"<uuid>","transaction_id":"<uuid>","product_id":"<uuid>","quantity":2,"price":"1500.00","subtotal":"3000.00","product_name":"Kopi","unit":"pcs"}]}}.
- Response galat: 400 UUID tidak valid; 401 autentikasi gagal; 403 role token tidak dikenal; 404 transaksi tidak ditemukan; 500 kegagalan server. Contoh 404: {"status":"error","message":"Transaksi tidak ditemukan"}.

## Dashboard

### GET /api/v1/dashboard/summary

- Akses/role: owner saja.
- Headers: Authorization: Bearer <token>.
- Path/query: tidak ada.
- Request body: tidak ada.
- Response sukses (200): {"status":"success","message":"Dashboard summary berhasil diambil","data":{"today_revenue":0,"month_revenue":0,"today_transactions":0,"month_profit_estimate":0,"top_products":[],"low_stock_products":[]}}.
- Response galat: 401 autentikasi gagal; 403 bukan owner; 500 kegagalan server. Contoh 403: {"status":"error","message":"Akses tidak diizinkan"}.

### GET /api/v1/dashboard/stats

- Akses/role: owner dan cashier.
- Headers: Authorization: Bearer <token>.
- Path/query: low_stock_threshold opsional integer 0–1000, default 10.
- Request body: tidak ada.
- Response sukses (200): {"status":"success","message":"Statistik dashboard berhasil diambil","data":{"total_products":0,"total_stock":0,"inventory_value":0,"out_of_stock":0,"low_stock":0,"total_categories":0,"today_transactions":0,"today_sales":0,"month_transactions":0,"month_sales":0}}.
- Response galat: 400 threshold tidak valid; 401 autentikasi gagal; 403 role token tidak dikenal; 500 kegagalan server. Contoh 400: {"status":"error","message":"low_stock_threshold harus berupa bilangan bulat antara 0 dan 1000"}.

## Reports

### GET /api/v1/reports/sales

- Akses/role: owner saja.
- Headers: Authorization: Bearer <token>.
- Path/query: salah satu type=daily|weekly|monthly (default monthly) atau start_date=YYYY-MM-DD dan end_date=YYYY-MM-DD inklusif; keduanya harus diberikan bersama dan berurutan.
- Request body: tidak ada.
- Response sukses (200): {"status":"success","message":"Laporan penjualan berhasil diambil","data":{"period":"monthly","total_revenue":0,"total_transactions":0,"total_profit_estimate":0,"daily_breakdown":[],"top_products":[]}}. Bila date range dipakai, field period dari controller bernilai custom.
- Response galat: 400 query/rentang tanggal tidak valid atau type dipakai bersama rentang tanggal; 401 autentikasi gagal; 403 bukan owner; 500 kegagalan server. Contoh 400: {"status":"error","message":"Rentang tanggal laporan tidak valid"}.

## Temuan kontrak

- Route GET /api/v1/auth/profile yang tertulis pada versi terdahulu tidak ditemukan pada route aplikasi; tidak didokumentasikan sebagai endpoint.
- GET /api/v1/products/:id menyertakan semua kolom produk dalam implementasi; contoh di atas disingkat dan bukan payload lengkap.
- Error DB pada sebagian controller dipetakan melalui helper menjadi 500 generik; pesan rinci tidak dijamin API.
