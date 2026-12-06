---
name: postgres-catheten
description: "Pola Postgres dan Sequelize CATHETEN: migrasi sequelize-cli, RLS, perbandingan waktu, kunci dan urutan kunci, kueri atomik, dan cara menguji di database lokal tanpa menyentuh database tayang. Muat untuk kerja di db/, lib/db, lib/layanan, lib/proses."
allowed-tools: Read, Grep, Glob, Bash(npx tsc *), Bash(npx eslint *), Bash(npx vitest *)
---
# postgres-catheten

Aturan khusus proyek ini (Supabase Postgres 17, Sequelize 6). Semuanya pernah menjadi bug atau temuan tinjauan.

## 1. KESELAMATAN DATA, baca dulu
- `.env.local` menunjuk ke database TAYANG berisi data hidup. **Setiap** perintah yang menyentuh database (`db:migrate`, `db:seed`, `reset-demo`, skrip `scripts/uji-e2e/*`) wajib didahului `export DATABASE_URL="postgres://<pengguna>:<sandi>@127.0.0.1:<port>/<database-lokal>"`. Variabel yang sudah diekspor tidak ditimpa oleh `--env-file`.
- Uji dijalankan di Postgres lokal (versi 16 cukup) dengan database sendiri per pekerjaan. Jangan memakai database tayang untuk uji. `npm run db:seed` tidak boleh dijalankan ulang di tayang; pulihkan data demo dengan `npm run reset-demo`.
- Jangan menghapus data tayang tanpa cadangan dan perintah pemilik. Hapus dalam satu transaksi, urut menurut kunci asing, dan cetak jumlah baris sebelum dan sesudah.

## 2. Skema dan migrasi
- Skema hanya lewat migrasi `sequelize-cli` di `db/migrations`. Tidak pernah `sync()`.
- Definisi kolom model ada di `db/models/kolom-*.ts` dan harus sama dengan migrasi. Kolom baru dari migrasi susulan ditambah lewat berkas kolom tambahan, bukan dengan mengubah migrasi pertama.
- Tiap migrasi punya `up` dan `down` yang aman. Buktikan naik → turun → naik di database lokal, dan pastikan `down` membuang SEMUA yang dibuat `up` (kolom, indeks, pemicu, fungsi).
- **`ALTER TYPE ... ADD VALUE IF NOT EXISTS`** tidak boleh di dalam transaksi dan harus idempoten (lihat `20261205221000-jenis-draf-data-usaha.ts`).
- Migrasi aditif (kolom boleh kosong, nilai enum baru) harus aman untuk versi aplikasi yang masih tayang. Jalankan migrasi sebelum deploy, oleh koordinator, bukan oleh worker.
- **Jangan memanggil `findOne`/`findAll` tanpa `attributes`** di jalur yang bisa berjalan sebelum migrasi: model memuat kolom baru dan kueri gagal "kolom tidak ada". Sebut atribut secara eksplisit.
- RLS aktif di semua tabel dan **tanpa kebijakan** (akses hanya lewat peran server). Tabel baru wajib `ENABLE ROW LEVEL SECURITY`.

## 3. Waktu
- Postgres menyimpan mikrodetik; `Date` JavaScript hanya milidetik. **Jangan membandingkan `updatedAt` dengan sama persis.** Pakai rentang 1 ms (`gte` kolom dan `lt` kolom + 1 ms). Kesalahan ini membuat tombol Setujui berulang tanpa henti.
- Cap waktu dari Meta berdetik dan jam server bisa berbeda. Untuk urutan peristiwa di server, bandingkan kolom yang ditulis server (`created_at`, `updated_at`), bukan cap waktu Meta.
- Zona waktu aplikasi WIB (`TZ=Asia/Jakarta`); tanggal kirim adalah `DATE`/string `YYYY-MM-DD`, bukan timestamp.

## 4. Kunci dan konkurensi
- **Urutan kunci tetap:** kunci akun (`accounts`, `LOCK.NO_KEY_UPDATE`) dulu, lalu draf (`FOR UPDATE`, `ORDER BY id`), lalu pesanan. Dipakai `putuskanDraf`, `ubahDraf`, `tandaiSelesai`, `ubahPesanan`. Urutan terbalik menyebabkan deadlock AB-BA antara web dan WhatsApp.
- Penyapu pesan memakai `pg_try_advisory_xact_lock` sehingga hanya satu sapuan berjalan. Klaim memakai `UPDATE ... RETURNING`; hasil disimpan terpisah (`simpanHasilSapuan`) agar hitungan percobaan bertahan saat proses mati.
- Pemeriksaan "masih sama sejak kartu dibuat" dilakukan di dalam transaksi yang mengunci barisnya, bukan sebelum transaksi.
- Hitung-lalu-sisipkan (misalnya kuota) harus atomik: kunci advisory per akun atau sisipan bersyarat. Dua panggilan bersamaan tidak boleh sama-sama lolos.
- Kolam koneksi maksimum 6. Konkurensi aplikasi (pembacaan AI paralel, sapuan, permintaan web) harus muat di dalamnya; transaksi dibuat pendek dan tanpa memanggil jaringan (AI, Meta) di dalamnya.

## 5. Kueri
- Semua lewat `kueriAkun(accountId)`. Tidak ada kueri yang tidak ber-`account_id`.
- Tanpa N+1. Kueri banyak baris memakai `include` atau satu kueri agregat, dan diberi uji hitung kueri. Pantau jumlah SQL per pesan saat menambah kueri di jalur pemrosesan pesan.
- Jumlah dan sisa dihitung dengan agregat di database atau di `lib/layanan`; web dan bot memakai fungsi yang sama.
- Tidak ada hapus permanen untuk data uang: pembatalan menyimpan pembayaran dan riwayat.

## 6. Menguji migrasi dan kueri
- Uji unit memakai tiruan; perilaku database yang penting (kunci, waktu, klaim, kuota) dibuktikan di Postgres lokal sungguhan (lihat `scripts/uji-e2e/klaim-sql.ts` dan `pagar-kartu.ts`). Waktu dimundurkan lewat SQL, bukan dengan menunggu.
- Uji konkurensi: jalankan N panggilan bersamaan dengan `Promise.all` dan periksa hasil akhirnya (jumlah baris, tidak ada deadlock, tepat sekian yang lolos).
- Setelah migrasi baru: `npm run db:migrate` di database lokal, `npm run db:seed`, lalu `npm run uji:e2e` penuh.
