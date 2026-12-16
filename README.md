# AturDuit Keluarga

AturDuit mencatat transaksi, tabungan, jadwal pembayaran, dan anggaran. Cloudflare menyajikan antarmuka dan memverifikasi identitas Google. Apps Script membaca dan menulis data Google Sheets.

## Backend Apps Script

1. Salin file di `apps-script` ke proyek Apps Script. Di **Project Settings → Script Properties**, isi `ATURDUIT_SHEET_ID` dengan ID spreadsheet.
2. Simpan kunci acak 32 byte dalam format heksadesimal sebagai properti `backendBridgeKey`. Gunakan kunci yang sama sebagai secret Worker `ATURDUIT_BACKEND_KEY`.
3. Deploy sebagai **Web app**, jalankan sebagai pemilik deployment, dan pilih akses **Anyone**. Endpoint ini memeriksa tanda tangan Worker sebelum membuka spreadsheet.
4. Pemilik spreadsheet mengelola anggota lewat **User Access**. Untuk pengaturan awal, properti opsional `members` menerima JSON seperti `[{"email":"editor@example.com","role":"editor"}]`.

## Cloudflare

1. Daftarkan origin web di **Authorized JavaScript origins** pada OAuth client Google bertipe **Web application**.
2. Isi `ATURDUIT_GOOGLE_CLIENT_ID` dengan client ID saat menjalankan `node cloudflare/build.mjs`.
3. Isi konfigurasi Worker `GOOGLE_CLIENT_ID` dengan client ID yang sama, `ATURDUIT_BACKEND_URL` dengan URL `/exec` Apps Script, dan secret `ATURDUIT_BACKEND_KEY` dengan kunci backend.
4. Gunakan `wrangler versions upload` dan `wrangler versions deploy` untuk merilis versi Worker.

Saat merilis versi yang memakai `getWorkspaceAccess`, perbarui deployment Apps Script terlebih dahulu, lalu rilis Worker dan build Ruang Keluarga. Uji login, peran, dan menu Donasi. Untuk rollback, kembalikan versi frontend dan Worker terlebih dahulu, lalu backend jika perlu.

Jalankan `node --test tests/concurrent-saves.test.mjs` sebelum rilis. Setelah build Ruang Keluarga diperbarui, muat ulang tab yang masih terbuka agar semua editor memakai pemeriksaan revisi yang sama. Ruang Keluarga menyimpan revisi transaksi sebagai named range berawalan `AturDuitTxn_` dan `AturDuitLegacy_`. Pemeriksaan ini berlaku untuk penyimpanan melalui aplikasi.

## Donasi QRIS

Simpan payload QRIS statis Serabut Store (NMID `ID1025367167661`) sebagai secret Worker `QRIS_STATIC`, lalu rilis Worker. Konverter EMVCo TLV diambil dari `serabut-web`. Nominal QRIS mengikuti nominal donasi dan gambar QR dirender di browser.

Setelah rilis, buka **Settings → Donasi** dan pindai QRIS dengan aplikasi pembayaran untuk memeriksa penerima dan nominal.
