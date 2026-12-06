# PROMPT: REMOVE PLATFORM INTEGRATION & CHANNEL ANALYTICS

Lakukan perubahan menyeluruh pada source code website dengan menghapus fitur Integrasi Platform dan Analisis Channel.

Tujuan utama adalah membersihkan seluruh komponen, halaman, konfigurasi, API, database, dan dependency yang berkaitan dengan integrasi YouTube dan Instagram serta fitur Analisis Channel.

## 1. HAPUS FITUR INTEGRASI PLATFORM

Hapus seluruh fitur Integrasi Platform dari website, meliputi:

- Integrasi YouTube Data API.
- Integrasi Instagram Graph API.
- Tombol Connect YouTube.
- Tombol Connect Instagram.
- Tombol Disconnect.
- Input YouTube API Key.
- Input Instagram Access Token.
- Input Instagram User ID.
- Status Connected / Disconnected.
- Test Connection.
- Pengaturan kredensial API.
- Seluruh halaman pengaturan Integrasi Platform.

Pastikan pengguna tidak lagi dapat menghubungkan website dengan akun YouTube maupun Instagram.

## 2. PUTUSKAN SELURUH KONEKSI API

Hapus seluruh koneksi dan komunikasi aplikasi dengan YouTube dan Instagram, termasuk:

- YouTube Data API v3.
- Instagram Graph API.
- YouTube Analytics API.
- API Endpoint YouTube.
- API Endpoint Instagram.
- OAuth dan Authorization.
- Access Token Management.
- API Request dan Response Handler.
- Webhook dan Callback.
- Cron Job atau Background Sync.
- Service dan Utility yang mengambil data YouTube dan Instagram.

Pastikan tidak ada lagi request HTTP maupun proses background yang mengakses kedua platform tersebut.

## 3. HAPUS FITUR ANALISIS CHANNEL

Hapus seluruh halaman, komponen, dan fungsi Analisis Channel.

Hapus elemen berikut:

**YouTube Analytics:**
- Channel Statistics.
- Total Subscribers.
- Total Views.
- Total Videos.
- Average Views.
- Top Performing Videos.
- Latest Videos.
- Video Performance.
- Grafik perkembangan channel.

**Instagram Analytics:**
- Total Followers.
- Total Posts.
- Total Reach.
- Total Engagement.
- Top Performing Posts.
- Latest Posts.
- Instagram Insights.
- Grafik performa Instagram.

Hapus juga seluruh filter tanggal, filter platform, tabel, grafik, dan kartu statistik yang khusus digunakan oleh fitur Analisis Channel.

## 4. BERSIHKAN NAVIGASI DAN DASHBOARD

Lakukan pembersihan UI secara menyeluruh:

- Hapus menu Integrasi Platform dari sidebar.
- Hapus menu Analisis Channel dari sidebar.
- Hapus submenu terkait YouTube dan Instagram.
- Hapus tombol navigasi menuju halaman tersebut.
- Hapus shortcut dan card dashboard yang mengarah ke fitur tersebut.
- Hapus notifikasi status integrasi.
- Hapus informasi koneksi platform pada halaman pengaturan.

Pastikan tidak ada menu kosong, halaman error, atau link navigasi yang rusak.

## 5. BERSIHKAN BACKEND DAN KONFIGURASI

Hapus seluruh kode backend yang hanya digunakan untuk fitur Integrasi Platform dan Analisis Channel:

- API Routes.
- Controllers.
- Services.
- Hooks.
- API Clients.
- Background Jobs.
- Webhooks.
- Scheduled Tasks.
- Environment Variables terkait YouTube dan Instagram.
- Konfigurasi OAuth.
- Token Management.
- Dependency atau SDK khusus integrasi kedua platform.

Hapus dependency yang sudah tidak digunakan setelah memastikan tidak dipakai fitur lain.

Jika terdapat data kredensial lama di database, hapus sesuai kebutuhan setelah memastikan tidak ada data penting milik pengguna yang ikut terhapus.

## 6. PERTAHANKAN FITUR LAINNYA

**SANGAT PENTING:**

Jangan menghapus atau mengubah fitur lain yang tidak berkaitan dengan Integrasi Platform dan Analisis Channel.

Pertahankan:
- Sistem Login dan Daftar.
- Local Authentication.
- IndexedDB.
- Dashboard utama.
- Fitur utama website.
- Pengaturan profil pengguna.
- Seluruh fitur pengelolaan konten yang masih digunakan.
- Desain UI/UX.
- Tema warna.
- Typography.
- Responsive Design.
- Navigasi fitur lainnya.

Jangan melakukan redesign keseluruhan website.

## 7. AUDIT DAN PENGUJIAN

Setelah penghapusan, lakukan pemeriksaan:

1. Tidak ada lagi menu Integrasi Platform.
2. Tidak ada lagi menu Analisis Channel.
3. Tidak ada tombol Connect YouTube.
4. Tidak ada tombol Connect Instagram.
5. Tidak ada API Request menuju YouTube dan Instagram.
6. Tidak ada penggunaan API Key atau Access Token lama.
7. Tidak ada komponen Analisis Channel yang tertinggal.
8. Tidak ada error pada browser console.
9. Tidak ada error pada backend.
10. Seluruh fitur lainnya tetap berfungsi normal.

## 8. TARGET AKHIR

Website tidak lagi memiliki fitur Integrasi Platform, koneksi YouTube, koneksi Instagram, maupun Analisis Channel.

Hapus fitur tersebut secara menyeluruh dari frontend, backend, database, konfigurasi, dan dependency yang terkait.

Pastikan hasil akhir website tetap bersih, profesional, responsif, dan seluruh fitur lainnya berjalan normal.

**Prioritaskan penghapusan secara menyeluruh tanpa merusak struktur project, database pengguna, authentication, maupun fitur utama aplikasi.**

---

**Catatan implementasi:** Lakukan audit dependency dan referensi kode sebelum menghapus file, agar tidak ada service yang masih digunakan fitur lain ikut terhapus.
