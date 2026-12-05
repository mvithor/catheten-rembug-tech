# CATHETEN

Dari chat ke catatan. Asisten pencatatan pesanan untuk usaha katering rumahan, dibuat untuk Jogja AI Innovation Sprint 2026.

Prototipe yang berjalan: https://catheten.abseninaja.com

## Masalah

Pesanan katering rumahan masuk lewat chat, voice note, dan nota tulisan tangan. Catatannya tersebar di kertas, WhatsApp, dan Excel, sehingga pesanan bisa tercecer atau sulit dicari lagi.

## Cara kerja

Pelanggan tetap memesan lewat chat biasa ke pemilik usaha. Pelanggan tidak berurusan dengan bot.

```mermaid
flowchart LR
    A[Pemilik meneruskan chat,<br>voice note, atau foto nota] --> B[AI membaca<br>menjadi formulir]
    B --> C[Program memeriksa]
    C --> D[Kartu: Setujui, Ubah, Tolak]
    D --> E[Jadwal, daftar masak,<br>tagihan, penjualan, Excel]
```

1. Pemilik meneruskan pesan ke kontak WhatsApp CATHETEN, atau menempelkannya di menu **Tambah** di web.
2. Gemini membaca pesan, termasuk suara dan gambar, lalu mengisi formulir pesanan.
3. Program memeriksa isian: setiap isian harus punya potongan kata dari pesan, hitungan total dan DP, kemungkinan pesanan ganda.
4. Bot mengirim kartu. Tidak ada yang tersimpan sebelum pemilik menekan **Setujui**.

## Yang bisa dilakukan

**Lewat WhatsApp**

- Mencatat pesanan dari teks, voice note, atau foto nota.
- Mengubah, membatalkan, dan mencatat pembayaran lewat kartu yang disetujui pemilik. Pesan revisi dikenali sebagai perubahan pesanan yang sudah ada, dengan nilai lama dan baru di kartu.
- Koreksi langsung setelah kartu, misalnya "bukan 20, 25".
- Harga yang disebut di pesan atau nota dipakai untuk pesanan itu dan ditandai bila beda dari daftar menu.
- Bertanya: "besok masak apa saja?", "siapa yang belum bayar?", "tagihan Bu Rina", "penjualan bulan ini?", "harga Paket A?".
- `hari ini` untuk jadwal, `web` untuk tautan masuk dasbor.
- Satu usaha bisa mendaftarkan beberapa nomor (pemilik dan tim). Nomor lain diabaikan.

**Lewat web**

Hari ini, Perlu dicek, Pesanan (ubah, catat pembayaran, batalkan), Tambah, Penjualan, Pelanggan, Menu dan harga, Pengaturan, serta unduhan Excel. Bot dan web memakai layanan bisnis yang sama, sehingga angkanya sama.

## Pembagian peran

| Peran | Tugas |
|---|---|
| AI (Gemini 3.5 Flash) | Membaca pesan menjadi formulir terstruktur. Untuk pertanyaan, hanya mengubahnya menjadi pencarian |
| Program | Memeriksa isian, menghitung total, sisa, dan rekap, menyusun semua balasan dari templat |
| Pemilik | Memutuskan: Setujui, Ubah, atau Tolak |

AI tidak menulis balasan bebas. Pesan di luar urusan pesanan ditolak, panjang pesan dibatasi, dan pemakaian AI per akun dibatasi per jam.

## Teknologi

| Lapisan | Yang dipakai |
|---|---|
| Web dan server | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui |
| Data | PostgreSQL 17 (Supabase), Sequelize 6 dengan migrasi, Row Level Security |
| AI | Google Gemini lewat `@google/genai` |
| WhatsApp | WhatsApp Cloud API (Meta). Adaptor Kirimdev tersedia sebagai pilihan |
| Lain-lain | zod, ExcelJS, Recharts, Vitest, ESLint |
| Server | Ubuntu 24.04, Nginx, HTTPS, PM2, Node.js 24 |

## Struktur folder

| Folder | Isi |
|---|---|
| `app/` | Halaman dan route handler (tipis) |
| `components/` | Komponen antarmuka per area |
| `lib/layanan/` | Aturan usaha, dipakai web dan WhatsApp |
| `lib/proses/`, `lib/periksa/` | Pemrosesan pesan dan pemeriksaan |
| `lib/ai/`, `lib/wa/`, `lib/db/` | Gemini, WhatsApp, database |
| `lib/kontrak/` | Skema dan tipe bersama |
| `db/` | Migrasi, model, data contoh |
| `docs/` | Spek, data uji, panduan deploy |

## Menjalankan di laptop

Butuh Node.js 24 dan PostgreSQL (misalnya proyek Supabase).

```bash
npm ci
cp .env.example .env.local   # isi nilainya, jangan dikomit
npm run db:migrate
npm run db:seed              # sekali saja; butuh SEED_OWNER_WA dan SEED_BASE_DATE
npm run dev
```

- Kunci Gemini: `GEMINI_API_KEY` dan `GEMINI_MODEL`.
- WhatsApp Meta: `WA_PENYEDIA=meta` dan variabel `META_*`; alamat webhook `/api/webhooks/meta`.
- `npm run reset-demo` mengembalikan data contoh.

Pemeriksaan sebelum mengirim perubahan:

```bash
npm run typecheck && npm run lint && npm test
```

`npm run eval` mengukur ketepatan pembacaan pada contoh di `docs/data` (contoh sintetis buatan tim).

## Keamanan dan privasi

- Tanda tangan webhook diverifikasi; pesan dari nomor yang tidak terdaftar diabaikan tanpa disimpan.
- Setiap kueri dibatasi ke akun usaha; Row Level Security aktif di semua tabel.
- Masuk tanpa kata sandi: tautan dari bot berlaku 30 menit.
- Berkas voice note dan foto tidak disimpan di server aplikasi. Teks dan transkripnya tersimpan sebagai bukti pesanan.
- Kebijakan privasi: `/privasi`.

## Batasan prototipe

- Demo memakai nomor uji resmi Meta, sehingga hanya nomor yang didaftarkan yang bisa berkirim pesan.
- Belum ada pendaftaran mandiri untuk usaha baru.
- Pesanan menu di luar daftar belum didukung.
- Belum diuji beban untuk banyak usaha sekaligus.
- Model AI cadangan belum dibuat.

## Dibangun dengan bantuan AI

Koordinasi memakai Orca: setiap agen AI bekerja di cabang git terpisah, hasilnya diperiksa (uji, typecheck, lint) sebelum digabung. Keputusan produk tetap di tangan tim.

| Model | Peran |
|---|---|
| Claude Sonnet 5.5 dan Opus 5.5 (Claude Code) | Koordinasi, perencanaan, penulisan kode |
| GPT-6.2 Sol (Codex) | Penulisan fitur inti, tinjauan silang |
| Gemini 4 Hydrogen dan Neon | Tugas antarmuka, tinjauan perubahan |

Perubahan penting ditinjau model dari keluarga yang berbeda dengan penulisnya.

## Yang disiapkan sebelum sprint

Sesuai peraturan sprint, kode produk ditulis mulai 5 Desember 2026. Yang sudah ada sebelumnya:

- Dokumen spek, desain, data uji, dan arahan agen (komit sebelum sprint, tanpa kode produk), disusun dengan bantuan AI.
- Server VPS, Nginx, HTTPS, dan subdomain, tanpa kode aplikasi.
- Proyek Supabase kosong, akun dan nomor WhatsApp, serta kunci API.
- Validasi awal dengan satu usaha katering rumahan.
