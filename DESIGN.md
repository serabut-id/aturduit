---
version: alpha
name: AturDuit
description: Identitas baru untuk keuangan keluarga dan usaha.
colors:
  primary: "#073F3C"
  accent: "#D8F578"
  surface: "#F7F8F2"
  white: "#FFFFFF"
  ink: "#142F2C"
  muted: "#526A63"
  tint: "#E1F0E8"
  edge: "#DCE5DD"
  red: "#B23932"
typography:
  body:
    fontFamily: DM Sans
    fontSize: 16px
    fontWeight: 400
    lineHeight: 1.5
  balance:
    fontFamily: Manrope
    fontSize: 44px
    fontWeight: 750
    lineHeight: 1.2
  heading:
    fontFamily: Manrope
    fontSize: 22px
    fontWeight: 700
    lineHeight: 1.3
spacing:
  tight: 8px
  base: 16px
  section: 32px
rounded:
  control: 12px
  panel: 24px
---

## Overview

AturDuit membantu keluarga melihat sisa uang setelah menabung dan memantau laba usaha. Identitas “Pagi di Teras” mengambil bentuk dari matahari yang muncul di atas garis terasering. Gunakan motif ini pada tanda merek dan bidang saldo agar kedua ruang terasa satu keluarga.

## Colors

Letakkan bidang hijau laut tua di atas kanvas putih beras. Gunakan hijau limau pada matahari, penanda terpilih, dan bagian grafik yang disorot. Pasangkan limau dengan tinta gelap. Sisakan putih untuk angka di bidang gelap dan permukaan rincian.

Gunakan merah hanya untuk kegagalan dan tindakan destruktif. Bedakan arah transaksi dengan tanda angka dan label, sehingga pengeluaran biasa tidak terlihat seperti kesalahan.

## Typography

Gunakan Manrope pada judul dan saldo, DM Sans pada navigasi, label, dan catatan. Rata kanankan nominal dalam daftar dengan angka tabular. Kecilkan ukuran saldo secara responsif sebelum memindahkannya ke baris berikutnya. Pertahankan seluruh digit rupiah.

## Layout

Awali dengan pilihan ruang dan periode. Letakkan label saldo di atas nominal, lalu rapatkan rincian pembentuknya dalam bidang yang sama. Di ruang usaha, sebutkan laba bersih dan pisahkan dari saldo kas.

Pada layar lebar, tempatkan aktivitas di kiri dan rincian anggaran di kanan. Pada ponsel, susun keduanya vertikal dan pindahkan navigasi ke bawah dengan ruang aman perangkat. Gunakan jarak terdekat untuk label dan nilai, jarak dasar untuk isi panel, dan jarak terlebar untuk pergantian bagian.

## Elevation & Depth

Gunakan warna permukaan dan garis tipis untuk memisahkan daftar. Pertahankan ilustrasi datar tanpa gradasi atau efek cahaya. Potong garis terasering di tepi bidang saldo dan jauhkan dari angka.

## Shapes

Gunakan lengkung panel untuk bidang saldo dan kelompok data. Gunakan lengkung kontrol pada input dan tombol. Gunakan siluet matahari setengah lingkaran di atas garis mendatar untuk tanda merek.

## Components

**Saldo.** Tampilkan pemasukan, pengeluaran, dan tabungan dengan bobot setara di bawah sisa uang keluarga. Sembunyikan ilustrasi dekoratif dari pembaca layar.

**Aktivitas.** Pasangkan ikon kategori dan nama transaksi di kiri, nominal di kanan. Letakkan tanggal dan kategori pada baris sekunder. Pindahkan tindakan ke bawah bila ruang sempit.

**Anggaran.** Pasangkan setiap indikator dengan nominal terpakai, batas, dan status teks. Pertahankan angka sebenarnya ketika batas terlampaui.

**Formulir dan navigasi.** Tonjolkan tindakan utama dengan hijau tua. Tampilkan fokus papan ketik dengan garis kontras, kesalahan di dekat isian, dan konfirmasi sebelum menghapus. Beri label pada tombol ikon dan tandai tujuan aktif secara visual serta semantik.
