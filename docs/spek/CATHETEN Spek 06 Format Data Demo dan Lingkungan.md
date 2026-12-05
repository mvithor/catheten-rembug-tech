---
type: keputusan
area: kompetisi
status: draf
created: 2026-12-05
updated: 2026-12-05
tags: [hackathon, cathetin, spek, data-demo, lingkungan]
---

# CATHETEN Spek 06 Format Data Demo dan Lingkungan

Kontrak **K6**, **K7**, **K8**. Dibaca semua. Kembali ke [[CATHETEN Spek 00 Indeks]].

## K6 Istilah dan format

| Hal | Bentuk |
|---|---|
| Tanggal | "Jumat, 11 Des" |
| Jam | "10.00" |
| Uang | "Rp500.000" |
| Status bayar | `belum_bayar` "Belum bayar" (merah, CircleX), `dp` "DP" (biru, lingkaran setengah), `lunas` "Lunas" (hijau, Check) |
| Status draf | "Perlu dicek" (kuning, TriangleAlert), "Disetujui", "Ditolak" |
| Cara | "Kirim", "Ambil sendiri" |
| Sumber | "Chat", "Voice note", "Foto nota", "Web" |
| Tombol | Setujui, Ubah, Tolak (sama dengan bot) |

Warna, huruf, dan menu mengikuti `DESIGN.md`.

## K9 Struktur folder (tanpa `src/`)

| Folder | Isi | Boleh diimpor oleh |
|---|---|---|
| `app/(dashboard)`, `app/masuk` | Halaman, `layout`, `loading`, `error` | |
| `app/api` | Route handler **tipis**: cek sesi, validasi zod, panggil layanan, balas | |
| `components/ui` | shadcn, tidak diubah tanpa perlu | halaman dan komponen |
| `components/<area>` | Komponen per layar atau rangka | halaman |
| `hooks` | Hook React | komponen klien |
| `lib/kontrak` | Skema dan tipe bersama | semua |
| `lib/format.ts` | **Satu-satunya** tempat format tanggal, jam, dan uang (K6). Fungsi murni | semua |
| `lib/layanan/<ranah>.ts` | Kueri dan aturan usaha per ranah (hari ini, draf, pesanan, penjualan, pelanggan, menu). Dipakai route web **dan** perintah WhatsApp, sehingga angkanya sama. Status bayar dan sisa dihitung di sini saja | server |
| `lib/proses` | Penyapu, pemilah, transaksi Setujui | server |
| `lib/db`, `lib/ai`, `lib/wa`, `lib/periksa` | Database, adapter AI, WhatsApp, pemeriksaan | server |
| `lib/ui` | Pengambil data sisi klien (`data.ts`) | komponen klien |
| `db/` | Migrasi, model, seeder | server dan skrip |

Komponen klien **tidak boleh** mengimpor `lib/db`, `lib/ai`, `lib/wa`, `lib/proses`, `lib/layanan`, atau `db/`.

## K7 Data demo

Satu himpunan untuk mock dan seed. Label "Data contoh" terlihat di web. `D` = `SEED_BASE_DATE` (default hari ini). Untuk Demoday D = 6 Des 2026.

Usaha: **Dapur Bu Sari**, pemilik Bu Sari, Sleman. Nomor pemilik dari `SEED_OWNER_WA` (tidak ditulis di repo).

| Menu | Harga | Satuan | Alias |
|---|---|---|---|
| Paket A | 35000 | box | paket a, pkt a |
| Nasi Ayam Bakar | 25000 | box | paket b, ayam bakar, nasi box ayam bakar |
| Snack Box | 12000 | box | snack, snek, kotak snack |
| Tumpeng Mini | 35000 | porsi | tumpeng, nasi kuning |

| Hari | Jam | Pelanggan | Item | Bayar | Cara |
|---|---|---|---|---|---|
| D-1 | 09.00 | Bu Ningsih | Paket A 25 | lunas | diantar |
| D | 10.00 | Bu Rina | Paket A 20 | DP 500000 | diantar, Jl. Melati 12 |
| D | 11.30 | Pak Darto | Nasi Ayam Bakar 30 | lunas | diantar, Balai Kelurahan |
| D | 15.00 | Mbak Dewi | Snack Box 15 | belum | diambil |
| D+1 | 07.00 | Bu Wulan | Snack Box 50 | DP 300000 | diantar |
| D+1 | 12.00 | Bu Sinta | Paket A 15 | lunas | diantar |
| D+1 | 16.00 | Pak Bayu | Nasi Ayam Bakar 20 | belum | diambil |
| D+3 | 10.00 | Pak Wahyu | Paket A 15 | belum | diantar, Kantor Desa |

Draf menunggu: Mbak Ayu (Snack Box 25, D+7, suara, jam dari "sore", alamat belum ada) dan Pak Joko (Nasi Ayam Bakar 40, D+6, chat, pembayaran belum disebut).

Untuk Penjualan: pesanan lampau lima bulan dibuat seeder secara deterministik (nilai per bulan sekitar 18 sampai 27 juta).

Data uji di `docs/data` (dua usaha) **terpisah** dari data demo.

## K8 Lingkungan

| Variabel | Isi | Tempat |
|---|---|---|
| `DATABASE_URL` | session pooler Supabase | VPS dan laptop |
| `SESSION_SECRET` | acak | VPS dan laptop |
| `APP_URL` | alamat publik | VPS |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | | VPS dan laptop |
| `KIRIMDEV_API_KEY`, `KIRIMDEV_PHONE_NUMBER_ID`, `KIRIMDEV_WEBHOOK_SECRET` | | VPS |
| `DEMO_ACCESS_CODE` | kode akun demo | VPS dan laptop |
| `SEED_OWNER_WA`, `SEED_BASE_DATE` | data awal | saat seed |
| `SWEEPER_ENABLED` | `on` hanya di VPS | VPS |
| `TZ`, `PORT`, `NODE_ENV` | `Asia/Jakarta`, `3000`, | VPS |

- Berkas env di VPS sudah ada; nama `KIRIMCHAT_*` diganti `KIRIMDEV_*` saat fondasi. Nilainya tidak dibaca atau dicetak.
- Repo hanya memuat `.env.example` tanpa nilai.
- Laptop dan VPS memakai satu database. Uji otomatis tidak menulis ke database. Data demo dikembalikan dengan `npm run reset-demo`.
- Proses pm2: `catheten`, satu instance. Build di laptop dengan `output: "standalone"`, dikirim dengan rsync, lalu `pm2 reload catheten`. Ikutkan `public` dan `.next/static`.
- Skrip: `dev`, `build`, `lint`, `test`, `db:migrate`, `db:seed`, `reset-demo`, `eval`.
