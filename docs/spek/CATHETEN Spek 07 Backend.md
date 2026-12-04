---
type: keputusan
area: kompetisi
status: draf
created: 2026-12-05
updated: 2026-12-05
tags: [hackathon, cathetin, spek, backend]
---

# CATHETEN Spek 07 Backend

Untuk Koordinator Backend dan worker Slot A. Wajib baca: `AGENTS.md`, [[CATHETEN Spek 01 Rencana Fase]], Spek 02 sampai 06. Kembali ke [[CATHETEN Spek 00 Indeks]].

## Batas berkas

Boleh: `app/api/**`, `lib/**` (kecuali `lib/ui`; `lib/kontrak` perlu persetujuan Utama), `db/**`, `instrumentation.ts`, `proxy.ts` atau `middleware.ts`, `eval/**`, uji backend. Tidak boleh menyentuh `app/(dashboard)`, `components`.

## Struktur

```
lib/kontrak/     skema zod dan tipe bersama (K1, K2, K3)
lib/db/          instance Sequelize, pembantu per akun
lib/ai/          adapter, prompt, gemini
lib/periksa/     pemeriksaan program, angka Jawa, tanggal
lib/wa/          klien Kirimdev, verifikasi tanda tangan, teks bot
lib/proses/      penyapu, pemilah, setujui
db/migrations  db/models  db/seeders
app/api/webhooks/kirimdev  app/api/web  app/api/masuk  app/api/sehat
```

## Tugas per fase

| Kode | Fase | Tugas | Selesai bila | Model |
|---|---|---|---|---|
| BE-1 | 1, sampai 10.15 | `lib/kontrak` dari K1 sampai K3, `mock/*.json` dari K7 | Frontend bisa mengimpor tipe dan mock | sol high |
| BE-2 | 1, sampai 10.40 | Migrasi semua tabel, model dan asosiasi, pembantu per akun, seeder, `reset-demo` | `db:migrate` dan `db:seed` jalan di Supabase | sol high |
| BE-3 | 2 | Webhook (urutan Spek 04), penyapu, pemilah dasar | Kiriman ganda tidak membuat baris ganda; pengirim tak terdaftar tidak tersimpan | sol high |
| BE-4 | 2 | Adapter Gemini teks, prompt, pemeriksaan program, buat draf | 10 contoh teks menjadi draf yang lolos zod | sol high |
| BE-5 | 3 | Kirim kartu, tombol, transaksi Setujui dan Tolak, teks bot | Ketuk dua kali tetap satu pesanan | sol high |
| BE-6 | 3 | Masuk (tautan dan kode demo), `GET hari-ini`, `GET ringkas`, `GET draf`, `PATCH draf`, setujui, tolak | Sesuai bentuk Spek 05 | sol medium |
| BE-7 | 4 | Voice note, menjawab draf, saran jam, perintah "hari ini" | Voice note Jawa demo menjadi kartu benar | sol high |
| BE-8 | 4 | `GET pesanan`, detail, `POST tambah`, `ekspor.xlsx` | Excel terbuka, jumlah kueri daftar tidak bergantung jumlah baris | sol medium |
| BE-9 | 5 | Pembayaran, ubah pesanan, teks tagihan, penjualan, pelanggan, menu, pengaturan | Sesuai Spek 05 | sol medium |
| BE-10 | 5 atau 6 | `eval` 30 contoh, rekap biaya dari `ai_calls` | Tabel akurasi per kolom | sol medium |

## Uji (sewajarnya, hanya inti)

Verifikasi tanda tangan, penyaring pengirim, pemeriksaan tanggal dan angka Jawa, transaksi Setujui, hitungan "hari ini" dan sisa bayar. Setiap perintah uji berbatas waktu dan menyebut berkasnya.
