# Ikan Asap Nusa Pesisir

Aplikasi pemesanan dan pengantaran produk olahan laut dari Dusun Tuing. Frontend React/Tailwind dan API Express berjalan sebagai dua aplikasi terpisah, dengan MySQL 8.4 sebagai sumber data spasial.

## Fitur aplikasi

- **Pelanggan:** daftar/masuk dengan nomor telepon, melihat delapan menu dan stok dari API, mengatur keranjang melalui drawer navbar, memilih area/lokasi Google Maps dan ongkir, lalu membayar dengan QRIS, COD, atau transfer bank.
- **Kurir:** melihat tugas yang ditugaskan Admin beserta alamat dan rute, termasuk penanda dan nominal tunai COD yang harus ditagih, lalu memperbarui status pengantaran.
- **Admin:** lima tab Operasional, Kelola Kurir, Ulasan, Menu & Stok, dan Rekap Penjualan; tambah akun kurir melalui `/api/admin/couriers` (password kosong memakai `IkanAsap123!`), lihat status dan jumlah pesanan kurir; verifikasi pembayaran dan alur pesanan bertahap; pantau rating dan ulasan pelanggan; buka/tutup outlet; edit menu, foto, stok, harga jual, dan HPP; laporan omzet, kas per metode pembayaran, modal, keuntungan, rincian pelanggan, CSV, dan cetak.
- **Pelacakan dan ulasan:** status pesanan bergerak dari `PENDING_CONFIRMATION` ke `PREPARING`, `ON_DELIVERY`, lalu `COMPLETED`. Pelanggan dapat mengonfirmasi penerimaan dan memberi satu ulasan (rating 1–5, tag, dan komentar) untuk tiap pesanan selesai; ulasan terbaru ditampilkan pada katalog pelanggan.
- **Geospasial:** `POINT` dan `POLYGON` outlet ber-SRID 4326 dengan indeks spasial. Link Google Maps berkoordinat menggunakan OSRM untuk jarak dan tarif Rp3.000 untuk jarak `<= 1,5 km`; selebihnya Rp5.000 + Rp1.500/km, dibulatkan ke Rp500 terdekat. Link singkat tanpa koordinat memakai tarif area lokal; pesanan tidak ditolak karena pemeriksaan coverage lama.
- **Peta:** Leaflet dengan pilihan layer Peta (OpenStreetMap) dan Satelit (Esri World Imagery) untuk tampilan Admin/Kurir. Drawer checkout memakai Google Maps/GPS dan pilihan area, bukan peta mini.
- **Lokasi checkout:** keranjang menggunakan tautan Google Maps, lokasi GPS, atau empat area cepat Dusun Tuing; tidak memerlukan peta mini Leaflet. Link Google Maps dengan koordinat `@lat,lng`, `q=lat,lng`, atau koordinat langsung dipakai untuk menghitung jarak/ongkir. Link pendek tanpa koordinat disimpan apa adanya dan memakai tarif lokal Rp3.000 (area Jl. Poros Selatan Rp5.000); kurir membuka tautan tujuan langsung di Google Maps.
- **Pembayaran:** metode `QRIS`, `COD`, dan `TRANSFER` disimpan pada pesanan. QRIS selalu dirender sebagai SVG tajam. Jika `VITE_QRIS_PAYLOAD` kosong atau tidak valid, aplikasi memakai payload QRIS simulasi yang jelas ditandai **demo**, bukan kode pembayaran; pesanan demo tidak menandai pembayaran terkonfirmasi. Untuk pembayaran sungguhan, pasang payload merchant resmi dengan CRC valid dan NMID yang cocok. Nominal QRIS statis harus dimasukkan di aplikasi pembayaran. Rekening BRI dan Bank Sumsel Babel ditampilkan dari nilai referensi-ui dan dapat dioverride lewat `VITE_TRANSFER_*`; pastikan nomor dan kepemilikannya benar sebelum menerima transfer sungguhan. QRIS/transfer kadaluarsa setelah 15 menit; pesanan COD baru dihitung lunas setelah kurir menandai pembayaran tunai diterima saat pengantaran selesai.

## Kesesuaian database dan batasan

| Kebutuhan | Dukungan pada dump awal | Evaluasi |
|---|---|---|
| Titik outlet | `outlets.location POINT SRID 4326` + spatial index | Sesuai; koordinat seed outlet berada di sekitar Dusun Tuing. |
| Zona pengantaran | `outlets.coverage_area POLYGON SRID 4326` + spatial index | Sesuai; polygon seed berdekatan dengan titik outlet. API memeriksa cakupan dengan `ST_Intersects` (termasuk titik di batas). |
| Titik pelanggan | `orders.delivery_location POINT SRID 4326` nullable | Disimpan bila link berisi koordinat. Link singkat Google Maps tanpa koordinat disimpan pada `delivery_maps_url`, sehingga titik spasial dibiarkan kosong dan tidak dipalsukan. |
| Jarak dan ongkir | `deliveries.distance_km DECIMAL` dan `delivery_fee DECIMAL` | Kolom penyimpanan sudah ada, tetapi dump tidak memuat algoritma rute atau rumus ongkir. API menghitungnya, lalu menyimpan hasil pada pesanan/pengantaran. |
| Akun/peran | `users.role` enum `CUSTOMER`, `COURIER`, `ADMIN` | Peran sesuai, tetapi dump awal tidak memiliki password; SQL final menambahkan `password_hash` dan akun demo. |

API `POST /api/maps/resolve` mengikuti redirect tautan Google Maps pendek dengan aman dan memprioritaskan koordinat pin `!3d...!4d...`, kemudian koordinat `og:image`, dan terakhir koordinat viewport `@lat,lng`. Response menyertakan `resolvedMapUrl` agar pelanggan dapat membuka titik pin yang terdeteksi. Jarak untuk cakupan dan tarif dihitung dengan Haversine (garis lurus), sedangkan OSRM digunakan untuk geometri rute kurir bila tersedia. Pengantaran dibatasi khusus seluruh 6 dusun Desa Mapur (perkiraan batas koordinat latitude -1.78 s/d -1.58, longitude 105.93 s/d 106.09) dan maksimal 25 km dari Outlet Dusun Tuing. Ongkir bertingkat 0–3 km Rp3.000, lebih dari 3–8 km Rp5.000, lebih dari 8–15 km Rp7.000, dan lebih dari 15–25 km Rp10.000.

SQL final di [`api/database.sql`](./api/database.sql) membuat database aplikasi terpisah `ikanasapnusapesisir_novasefia_app` dengan delapan menu awal, data spasial, hash password, data pesanan, dan seluruh metode pembayaran. Untuk database yang sudah ada, jalankan berurutan migrasi `001_ui_refresh.sql`, `002_payment_methods.sql`, `003_google_maps_delivery.sql`, [`api/migrations/004_admin_operations_and_reports.sql`](./api/migrations/004_admin_operations_and_reports.sql), `api/migrations/005_order_tracking_and_reviews.sql`, `api/migrations/006_maps_link_resolution.sql`, `api/migrations/007_mapur_delivery_coverage.sql`, lalu `api/migrations/008_mapur_six_villages_delivery_range.sql`. Migrasi 004 menambahkan status buka/tutup outlet, kolom foto dan HPP, snapshot HPP untuk tiap item pesanan, serta status dapur/pengantaran. Migrasi 005 menambahkan tahap konfirmasi awal dan tabel ulasan satu-per-pesanan, serta menyelaraskan pesanan lama yang masih berjalan. Migrasi 006 menyelaraskan titik Outlet Dusun Tuing; migrasi 007 memperluas batas cakupan awal ke wilayah Desa Mapur; migrasi 008 memperluas batas cakupan ke seluruh enam dusun Desa Mapur. HPP menu lama diisi 60% harga jual; HPP pada item transaksi disimpan sebagai snapshot agar laporan historis tidak berubah saat harga menu diedit. Status pembayaran disimpan terpisah dari status pesanan; status selesai pengantaran adalah `COMPLETED`. Peta kurir menunjukkan rute yang dihitung saat pesanan dibuat; pelacakan GPS kurir real-time belum termasuk.

## Persiapan database

Gunakan MySQL 8.4. Impor `api/database.sql` satu kali melalui phpMyAdmin atau MySQL CLI, misalnya dari Command Prompt pada direktori proyek:

```bat
mysql -u root -p < api\database.sql
```

Jika database aplikasi sudah dibuat sebelumnya, **jangan impor ulang skrip inisialisasi penuh**. Terapkan migrasi ini untuk menambah data yang hilang dan menyamakan outlet/tarif:

```bat
mysql -u root -p < api\migrations\001_ui_refresh.sql
mysql -u root -p < api\migrations\002_payment_methods.sql
mysql -u root -p < api\migrations\003_google_maps_delivery.sql
mysql -u root -p < api\migrations\004_admin_operations_and_reports.sql
mysql -u root -p < api\migrations\005_order_tracking_and_reviews.sql
mysql -u root -p < api\migrations\006_maps_link_resolution.sql
mysql -u root -p < api\migrations\007_mapur_delivery_coverage.sql
mysql -u root -p < api\migrations\008_mapur_six_villages_delivery_range.sql
```

Tiga akun demo disertakan di SQL:

| Peran | Nomor telepon |
|---|---|
| Pelanggan | `081234567890` |
| Kurir | `082198765432` |
| Admin | `081122334455` |

Kata sandi ketiganya: `IkanAsap123!`. Ganti akun/kredensial demo dan `JWT_SECRET` sebelum pemakaian di luar pengembangan lokal.

## Menjalankan aplikasi

Gunakan Node.js 18 atau lebih baru. Siapkan konfigurasi API terlebih dahulu:

```powershell
Copy-Item api\.env.example api\.env
```

Jika memakai Node.js bawaan Laragon dan perintah `node` belum ada di `PATH`, tambahkan folder runtime pada masing-masing terminal PowerShell:

```powershell
$env:PATH = 'C:\laragon\bin\nodejs\node-v22;' + $env:PATH
```

Sesuaikan `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, dan `JWT_SECRET` pada `api\.env`. `FRONTEND_ORIGIN` menerima satu atau beberapa origin yang dipisahkan koma (contoh bawaan mencakup `localhost` dan `127.0.0.1`). Jalankan API di terminal pertama:

```powershell
cd api
npm install
npm run dev
```

Jalankan frontend di terminal kedua:

```powershell
cd frontend-ikan-asap
npm install
npm run dev
```

Buka `http://localhost:5173`. API tersedia di `http://localhost:4000/api`; endpoint health: `http://localhost:4000/api/health`. Untuk alamat API lain, buat `frontend-ikan-asap/.env` dengan `VITE_API_URL=http://localhost:4000/api`.

Salin `frontend-ikan-asap/.env.example` menjadi `frontend-ikan-asap/.env`, lalu isi payload QRIS merchant resmi yang cocok dengan NMID dan nama outlet untuk mengganti QR simulasi. Jangan mengisi payload QRIS dengan NMID saja. Nilai rekening bawaan berasal dari `referensi-ui`; verifikasi kepemilikan rekening sebelum aplikasi dipakai untuk menerima pembayaran. Setelah mengubah variabel `VITE_*`, mulai ulang Vite agar nilainya dimuat.

Tarif awal outlet: Rp3.000 untuk jarak sampai dengan 1,5 km; selebihnya Rp5.000 + Rp1.500 per km rute (pembulatan ke Rp500 terdekat). OSRM, tile OpenStreetMap, dan Esri World Imagery bergantung pada internet serta kebijakan layanan masing-masing.
