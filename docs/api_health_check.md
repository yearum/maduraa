# Hasil Health Check API Production

- Target: https://maduraa-server.vercel.app
- Tanggal uji: 27 Desember 2026 pukul 18.03.21 WIB
- Batas waktu per request: kurang dari 5 detik
- Hasil keseluruhan: Lulus

## Cakupan

CRUD UMKM pada proyek ini berarti pengelolaan data katalog usaha: kategori (`/api/v1/categories`) dan produk (`/api/v1/products`). Pengujian membuat data dengan nama/SKU berawalan `TEST-HC-`, memperbarui dan menghapus hanya ID yang diperoleh dari pembuatan data tersebut. Tidak ada endpoint transaksi yang dipanggil dan tidak ada transaksi yang dibuat.

Route hapus produk dan kategori menjalankan SQL `DELETE ... RETURNING`; operasi ini menghapus record secara fisik, bukan menonaktifkannya.

## Hasil per request

| Endpoint | Status | Waktu respons | JSON sesuai format | Lulus/Gagal |
|---|---:|---:|---|---|
| `GET /api/v1/health` | HTTP 200 | 1856 ms | Sesuai | Lulus |
| `GET /api/v1/products` | HTTP 401 | 608 ms | Sesuai | Lulus |
| `POST /api/v1/auth/login` | HTTP 401 | 611 ms | Sesuai | Lulus |
| `POST /api/v1/auth/login` | HTTP 200 | 851 ms | Sesuai | Lulus |
| `GET /api/v1/dashboard/summary` | HTTP 200 | 1812 ms | Sesuai | Lulus |
| `GET /api/v1/dashboard/stats` | HTTP 200 | 922 ms | Sesuai | Lulus |
| `POST /api/v1/products` | HTTP 400 | 607 ms | Sesuai | Lulus |
| `GET /api/v1/products/not-a-uuid` | HTTP 400 | 513 ms | Sesuai | Lulus |
| `GET /api/v1/products/c3f81b59-a452-4af1-8181-84ad256a96fc` | HTTP 404 | 714 ms | Sesuai | Lulus |
| `POST /api/v1/categories` | HTTP 201 | 920 ms | Sesuai | Lulus |
| `GET /api/v1/categories` | HTTP 200 | 717 ms | Sesuai | Lulus |
| `PUT /api/v1/categories/1ee99c44-f681-405a-805b-24af2d465aa7` | HTTP 200 | 1036 ms | Sesuai | Lulus |
| `POST /api/v1/products` | HTTP 201 | 702 ms | Sesuai | Lulus |
| `GET /api/v1/products?search=TEST-HC-1798369401761-e06253e6-PRODUCT&limit=100` | HTTP 200 | 847 ms | Sesuai | Lulus |
| `GET /api/v1/products/b2c05a39-d0ae-4faa-a0b4-e45091a0fb1b` | HTTP 200 | 666 ms | Sesuai | Lulus |
| `PUT /api/v1/products/b2c05a39-d0ae-4faa-a0b4-e45091a0fb1b` | HTTP 200 | 739 ms | Sesuai | Lulus |
| `DELETE /api/v1/products/b2c05a39-d0ae-4faa-a0b4-e45091a0fb1b` | HTTP 200 | 718 ms | Sesuai | Lulus |
| `GET /api/v1/products/b2c05a39-d0ae-4faa-a0b4-e45091a0fb1b` | HTTP 404 | 816 ms | Sesuai | Lulus |
| `DELETE /api/v1/categories/1ee99c44-f681-405a-805b-24af2d465aa7` | HTTP 200 | 716 ms | Sesuai | Lulus |
| `GET /api/v1/categories` | HTTP 200 | 770 ms | Sesuai | Lulus |

## Catatan

Request gagal: 0 dari 20.

Skrip tidak menulis email, password, token, maupun isi kredensial ke laporan atau output terminal.
Pengujian ini dilakukan setelah deployment CD dari branch main (CD #1) berhasil.