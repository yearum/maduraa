# Hasil Health Check API Production

- Target: https://maduraa-server.vercel.app
- Tanggal uji: 23 Desember 2026 pukul 19.42.33 WIB
- Batas waktu per request: kurang dari 5 detik
- Hasil keseluruhan: Lulus

## Cakupan

CRUD UMKM pada proyek ini berarti pengelolaan data katalog usaha: kategori (`/api/v1/categories`) dan produk (`/api/v1/products`). Pengujian membuat data dengan nama/SKU berawalan `TEST-HC-`, memperbarui dan menghapus hanya ID yang diperoleh dari pembuatan data tersebut. Tidak ada endpoint transaksi yang dipanggil dan tidak ada transaksi yang dibuat.

Route hapus produk dan kategori menjalankan SQL `DELETE ... RETURNING`; operasi ini menghapus record secara fisik, bukan menonaktifkannya.

## Hasil per request

| Endpoint | Status | Waktu respons | JSON sesuai format | Lulus/Gagal |
|---|---:|---:|---|---|
| `GET /api/v1/health` | HTTP 200 | 2562 ms | Sesuai | Lulus |
| `GET /api/v1/products` | HTTP 401 | 403 ms | Sesuai | Lulus |
| `POST /api/v1/auth/login` | HTTP 401 | 621 ms | Sesuai | Lulus |
| `POST /api/v1/auth/login` | HTTP 200 | 632 ms | Sesuai | Lulus |
| `GET /api/v1/dashboard/summary` | HTTP 200 | 1853 ms | Sesuai | Lulus |
| `GET /api/v1/dashboard/stats` | HTTP 200 | 781 ms | Sesuai | Lulus |
| `POST /api/v1/products` | HTTP 400 | 518 ms | Sesuai | Lulus |
| `GET /api/v1/products/not-a-uuid` | HTTP 400 | 1000 ms | Sesuai | Lulus |
| `GET /api/v1/products/e0d7a97d-a730-4636-b6ff-a1b07d95f30e` | HTTP 404 | 734 ms | Sesuai | Lulus |
| `POST /api/v1/categories` | HTTP 201 | 921 ms | Sesuai | Lulus |
| `GET /api/v1/categories` | HTTP 200 | 1607 ms | Sesuai | Lulus |
| `PUT /api/v1/categories/bc3c6c06-7000-48d3-8149-9ad8d73b1270` | HTTP 200 | 1115 ms | Sesuai | Lulus |
| `POST /api/v1/products` | HTTP 201 | 758 ms | Sesuai | Lulus |
| `GET /api/v1/products?search=TEST-HC-1798029753704-e7fa678c-PRODUCT&limit=100` | HTTP 200 | 922 ms | Sesuai | Lulus |
| `GET /api/v1/products/364923c8-a271-424b-80a3-11672d0d196f` | HTTP 200 | 693 ms | Sesuai | Lulus |
| `PUT /api/v1/products/364923c8-a271-424b-80a3-11672d0d196f` | HTTP 200 | 725 ms | Sesuai | Lulus |
| `DELETE /api/v1/products/364923c8-a271-424b-80a3-11672d0d196f` | HTTP 200 | 691 ms | Sesuai | Lulus |
| `GET /api/v1/products/364923c8-a271-424b-80a3-11672d0d196f` | HTTP 404 | 753 ms | Sesuai | Lulus |
| `DELETE /api/v1/categories/bc3c6c06-7000-48d3-8149-9ad8d73b1270` | HTTP 200 | 687 ms | Sesuai | Lulus |
| `GET /api/v1/categories` | HTTP 200 | 850 ms | Sesuai | Lulus |

## Catatan

Pengujian dilakukan pada deployment sebelum CD dari branch main dijalankan, dan perlu diulang setelah CD berhasil.

Request gagal: 0 dari 20.

Skrip tidak menulis email, password, token, maupun isi kredensial ke laporan atau output terminal.
