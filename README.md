# AturDuit Keluarga

Aplikasi Google Apps Script untuk mencatat transaksi, tabungan, jadwal pembayaran, dan anggaran keluarga. Antarmuka memakai HTML Service dan data disimpan di Google Sheets.

## Konfigurasi Apps Script

1. Salin file di folder `apps-script` ke proyek Google Apps Script.
2. Buka **Project Settings → Script Properties** dan isi `ATURDUIT_SHEET_ID` dengan ID spreadsheet AturDuit.
3. Pemilik spreadsheet bisa mengelola anggota melalui aplikasi. Untuk konfigurasi awal, properti opsional `members` menerima JSON seperti `[{"email":"editor@example.com","role":"editor"}]`. Izin spreadsheet pengguna juga harus sesuai.
4. Deploy sebagai **Web app**, dengan **Execute as → User accessing the web app**. Pilih cakupan akses sesuai pengguna yang membutuhkan aplikasi.

Untuk memperbarui versi live dengan URL yang sama, edit deployment yang ada dan pilih **New version**. Repository ini berisi source code. Aplikasi berjalan di Google Apps Script dan antarmukanya memakai `google.script.run`.

## Frontend Cloudflare

Build dengan `node cloudflare/build.mjs` dan deploy hasilnya dengan Wrangler. Build memakai HTML yang sama dengan Apps Script.

Untuk mengaktifkan login, isi variabel build `ATURDUIT_GOOGLE_CLIENT_ID` dan `ATURDUIT_API_DEPLOYMENT_ID`. Gunakan OAuth client tipe **Web application** dan daftarkan origin frontend di **Authorized JavaScript origins**. Deploy Apps Script sebagai **API executable**. OAuth client dan Apps Script harus memakai proyek Google Cloud standar yang sama dengan Apps Script API aktif. Frontend meminta izin Google atas nama pengguna, lalu Apps Script menerapkan peran AturDuit dan izin spreadsheet pengguna.

Build tanpa kedua variabel menampilkan status login belum dikonfigurasi dan tidak memuat data. Uji dengan akun yang diberi akses dan akun yang ditolak sebelum mengalihkan domain produksi.
