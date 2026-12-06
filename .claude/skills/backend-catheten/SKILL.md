---
name: backend-catheten
description: "Pola backend CATHETEN: route tipis, layanan sebagai satu-satunya sumber angka, AI hanya mengisi formulir, pemrosesan pesan WhatsApp yang idempoten dan tidak pernah diam. Muat untuk kerja di app/api, lib/layanan, lib/proses, lib/ai, lib/wa, lib/periksa."
allowed-tools: Read, Grep, Glob, Bash(npx tsc *), Bash(npx eslint *), Bash(npx vitest *)
---
# backend-catheten

Aturan di sini lahir dari bug nyata saat pengujian WhatsApp, bukan teori umum. Baca bersama `AGENTS.md` dan `docs/spek` (terutama 03, 04, 07, 12). Spek mengalahkan skill ini.

## 1. Pembagian tugas (jangan dilanggar)
- **AI hanya mengisi formulir.** `lib/ai` mengubah pesan, suara, atau foto menjadi JSON bertipe (zod strict). AI tidak menulis balasan, tidak menghitung total, tidak menyimpan, tidak memutuskan.
- **Program memeriksa dan menghitung.** `lib/periksa` memeriksa isian (bukti harus potongan persis dari pesan, tanggal, ganda, menu di luar daftar). Status bayar dan sisa dihitung di `lib/layanan` saja.
- **Pemilik memutuskan.** Setiap tulis data lewat kartu lama → baru lalu Setujui. Sasaran (pesanan atau pelanggan yang dimaksud) tidak pernah ditebak: bila ragu, bot bertanya.
- Semua balasan bot adalah templat program (`lib/wa/teks*.ts`). Data pengguna yang dimasukkan ke teks WhatsApp wajib lewat pembantu `lib/wa/format-wa.ts` (`bersih`, `tebal`, `miring`, `coret`) supaya tanda format dan baris baru tidak menyuntik teks.

## 2. Bentuk kode
- Route di `app/api/**` tipis: sesi, zod, panggil layanan, balas. Tanpa aturan usaha di route.
- Layanan di `lib/layanan/<ranah>.ts`, dipakai bersama route web dan perintah WhatsApp. Angka di bot dan di web harus sama karena memakai layanan yang sama; ada uji yang membandingkannya.
- Semua kueri lewat `kueriAkun(accountId)` (`lib/db/akun.ts`). Tidak ada kueri tanpa `account_id`.
- Format tanggal, jam, dan uang hanya dari `lib/format.ts`. Tanggal kirim adalah string `YYYY-MM-DD` dalam WIB; pakai `tanggalJakarta`, jangan `new Date().toISOString().slice(0, 10)`.
- Sebelum membuat fungsi baru, cari yang sudah ada. Jalur banyak baris diberi uji hitung kueri (tanpa N+1).
- `ekstrak()` di `lib/ai` tidak pernah melempar; kegagalan menjadi hasil `berhasil: false` dan pemanggil memutuskan balasan.

## 3. Pemrosesan pesan WhatsApp
Alur: webhook (verifikasi tanda tangan, `event_id` = wamid unik, nomor tak terdaftar diabaikan tanpa disimpan) → baris `inbox_messages` berstatus `baru` → penyapu (kunci advisory, klaim, jendela tunggu) → pemilah → ekstraksi → pemeriksaan → kartu → Setujui.
- **Setiap pesan mendapat tepat satu balasan yang berarti.** Bot tidak pernah diam. Sebelum menutup pesan sebagai `selesai`, pastikan balasan atau kartunya benar-benar terkirim; kegagalan kirim harus membuat pesan bisa diulang.
- **Idempoten.** Kunci kirim memakai ID pesan (`<aksi>:<id pesan>`). Meta tidak mengenal Idempotency-Key; klien menyimpan ingatan per proses. Percobaan ulang tidak boleh menggandakan kartu, balasan, atau tautan masuk.
- **Percobaan ulang sebagian.** Bila satu sub-kelompok gagal, yang sukses ditutup, yang gagal diulang. Koreksi untuk kartu yang sama diproses berurutan dan berhenti di kegagalan pertama, supaya koreksi lama tidak menimpa yang baru.
- **Jendela tunggu.** `JENDELA_TENANG_DETIK = 8`, `TUNGGU_MAKSIMAL_DETIK = 20` per nomor pengirim. Bila batas maksimal yang memicu, hanya pesan berumur >= 8 detik yang diklaim, supaya "ya" yang baru tiba tidak ikut ditarik sebelum kartunya terkirim.
- **"ya"/"setujui" tanpa tombol** (teks atau suara) hanya sah bila ditulis SETELAH kartu versi terkini terkirim (bandingkan `created_at` pesan di server dengan `drafts.updated_at`; jangan memakai cap waktu Meta, jamnya bisa meleset). Pesan terusan, kalimat bertanda tanya, dan kata yang mengandung angka bukan keputusan. Bila ada beberapa kartu menunggu, bot meminta mengetuk tombol.
- **Konkurensi.** Pembacaan AI untuk pesanan baru yang saling bebas boleh bersamaan (`PEMROSESAN_PARALEL`, 1–8, bawaan 4); menyimpan dan mengirim kartu tetap berurutan. Kolam koneksi hanya 6.
- **Batas AI per jam per akun** (`BATAS_AI_PER_JAM`, bawaan 60) dicek sebelum memanggil AI. Teks batas tidak boleh menulis angka yang bisa salah.

## 4. Kartu dan persetujuan
- Identitas versi kartu adalah `kartuWaId`; tombol yang membawa kartu lama dijawab "kartu sudah diperbarui" dan kartu terbaru dikirim ulang.
- Tulis perubahan ke draf: naikkan `updatedAt` (versi baru) dan kosongkan `kartuWaId`, supaya kartu lama tidak bisa menyetujui isi baru.
- Setujui dua kali, tombol dan web bersamaan, atau web memutus lebih dulu: hasilnya satu pesanan, dan WhatsApp menjelaskan "sudah tersimpan" atau "sudah ditolak".
- Teks untuk pelanggan dikirim sebagai pesan terpisah, tanpa tautan masuk dan tanpa label, supaya aman diteruskan.

## 5. Menguji
- Mulai dari uji. `perl -e 'alarm 240; exec @ARGV' npm test`, `npm run typecheck`, `npm run lint`; sebut berkas uji secara eksplisit bila memungkinkan.
- **Uji ujung ke ujung** ada di `scripts/uji-e2e` (`npm run uji:e2e`): webhook bertanda tangan → penyapu → Gemini nyata → balasan WhatsApp tiruan → pemeriksaan database. Skrip menolak jalan bila `DATABASE_URL` bukan lokal.
- Jangan hijau palsu: kode keluar harus bukan nol bila ada pemeriksaan gagal, bagian yang dilewati tertulis DILEWATI, dan uji penting dibuktikan lewat mutasi (rusakkan perilaku, uji harus merah). Cocokkan angka pada baris yang tepat (jumlah di baris menu), jangan sekadar "angka itu muncul di kartu".
- Gemini tidak deterministik. Bila satu skenario gagal karena AI (misalnya "Ya" terusan terbaca sebagai pesanan), jalankan ulang bagian itu dan laporkan jujur; jangan melonggarkan pemeriksaan agar hijau.

## 6. Larangan
- Jangan membaca atau mencetak `.env*`. Jangan menulis kunci, alamat server, nomor telepon, atau jalur pribadi ke berkas yang dikomit (repo publik).
- Jangan menambah AI di tempat yang bisa dikerjakan program. Jangan membiarkan AI menulis kalimat untuk pelanggan.
