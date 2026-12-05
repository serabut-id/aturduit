# AturDuit Keluarga

Aplikasi Google Apps Script untuk mencatat transaksi, tabungan, jadwal pembayaran, dan anggaran keluarga. Antarmuka memakai HTML Service dan data disimpan di Google Sheets.

## Konfigurasi Apps Script

1. Salin file di folder `apps-script` ke proyek Google Apps Script.
2. Buka **Project Settings → Script Properties** dan isi `ATURDUIT_SHEET_ID` dengan ID spreadsheet AturDuit.
3. Pemilik spreadsheet bisa mengelola anggota melalui aplikasi. Untuk konfigurasi awal, properti opsional `members` menerima JSON seperti `[{"email":"editor@example.com","role":"editor"}]`. Izin spreadsheet pengguna juga harus sesuai.
4. Deploy sebagai **Web app**, dengan **Execute as → User accessing the web app**. Pilih cakupan akses sesuai pengguna yang membutuhkan aplikasi.

Untuk memperbarui versi live dengan URL yang sama, edit deployment yang ada dan pilih **New version**. Repository ini berisi source code. Aplikasi berjalan di Google Apps Script dan antarmukanya memakai `google.script.run`.
