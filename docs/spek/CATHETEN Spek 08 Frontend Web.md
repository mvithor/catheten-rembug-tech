---
type: keputusan
area: kompetisi
status: draf
created: 2026-12-05
updated: 2026-12-05
tags: [hackathon, cathetin, spek, frontend, desain]
---

# CATHETEN Spek 08 Frontend Web

Untuk Koordinator Frontend Web dan worker Slot B. Wajib baca: `AGENTS.md`, `DESIGN.md`, [[CATHETEN Spek 05 API Web dan Masuk]], [[CATHETEN Spek 06 Format Data Demo dan Lingkungan]], [[CATHETEN Spek 01 Rencana Fase]]. Skill: `antislop`, `antislop-ui`, `antislop-layoutmobile`, `antislop-human`, `anti-slop-id`. Kembali ke [[CATHETEN Spek 00 Indeks]].

Satu web responsif: di HP mengikuti layar seluler desain, di laptop mengikuti layar web 1440 px. Bukan aplikasi native. Rujukan visual: PDF desain 30 halaman (Koordinator Utama memberi berkas atau tangkapan halamannya di spek tugas).

## Batas berkas

Boleh: `app/(dashboard)/**`, `app/masuk/**`, `app/globals.css`, `components/**`, `lib/ui/**`, `mock/**` (setelah BE-1), `public/**`. Impor tipe dari `lib/kontrak`, tidak mengubahnya.

## Rute

| Rute | Layar | Halaman PDF | Prioritas |
|---|---|---|---|
| `/` | Hari ini | 2 sampai 4 | P0 |
| `/cek`, `/cek/[id]` | Perlu dicek | 5 sampai 9 | P0 |
| `/masuk` | Masuk dan kode demo | 27 | P0 |
| `/pesanan`, `/pesanan/[id]` | Daftar, detail, ubah | 10 sampai 16 | P1 (ubah P2) |
| `/tambah` | Tempel teks. Rekam suara dan foto nonaktif "Segera" | 17, 18 | P1 |
| `/penjualan` | Ringkasan dan grafik | 19, 20 | P2 |
| `/pelanggan` | Daftar | 21, 22 | P3 |
| `/menu` | Daftar dan formulir | 23 sampai 26 | P3 |
| `/pengaturan` | Profil, sambungan, keluar | 27, 28 | P3 |

Popup dan toast: halaman 29 dan 30.

## Tugas per fase

| Kode | Fase | Tugas | Selesai bila |
|---|---|---|---|
| FE-1 | 1 | Token `DESIGN.md`, huruf, rangka sidebar inset, tab bawah, lembar Lainnya, semua rute berisi "Segera" | Navigasi jalan di 390 dan 1440 px |
| FE-2 | 2 | Hari ini dan Perlu dicek dari mock, kutipan bukti, kolom ragu, saran jam | Kedua layar sesuai desain di dua lebar |
| FE-3 | 3 | Sambung API, toast, segarkan 10 detik, `/masuk` | Setujui dari web mengubah Hari ini |
| FE-4 | 4 | Pesanan (tabel berpaginasi, tab status, cari, daftar seluler), detail, Tambah, dialog Unduh Excel | Tersambung API |
| FE-5 | 5 | Ubah pesanan, Catat pembayaran, teks tagihan, Penjualan, Pelanggan, Menu, Pengaturan, saring tanggal | Tidak ada tautan mati |

Model Slot B: sol medium.

## Aturan layar

- Setiap layar punya keadaan kosong, memuat (kerangka), dan galat dengan tombol "Coba lagi".
- Label "Data contoh" terlihat saat akun demo.
- Tanpa gulir ke samping di 360 px. Target sentuh minimal 44 px di HP.
- Grafik sederhana buatan sendiri atau komponen chart shadcn. Tidak ada blok berbayar.
- Di akhir tugas UI: laporan Delivery Gate antislop, singkat.
