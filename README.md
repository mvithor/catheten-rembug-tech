# CATHETEN

Dari chat ke catatan. Asisten pencatatan pesanan untuk usaha katering rumahan, dibuat untuk Jogja AI Innovation Sprint 2026.

Prototipe yang berjalan: https://catheten.abseninaja.com

## Masalah

Pesanan katering rumahan masuk lewat chat, voice note, dan nota tulisan tangan. Catatannya tersebar di kertas, WhatsApp, dan Excel, sehingga pesanan bisa tercecer, salah hitung, atau sulit dicari lagi. Saat pesanan datang bertubi-tubi, pemilik kehilangan waktu untuk menyalin ulang.

## Cara kerja

Pelanggan tetap memesan lewat chat biasa ke pemilik usaha. Pelanggan tidak berurusan dengan bot. Pemilik meneruskan pesan ke kontak WhatsApp CATHETEN, atau menempelkannya di menu **Tambah** di web.

```mermaid
flowchart LR
    A["Pemilik meneruskan chat,<br>voice note, atau foto nota"] --> B["Webhook: tanda tangan<br>diverifikasi, nomor terdaftar saja"]
    B --> C["Jeda singkat, lalu pesan<br>dikelompokkan per pesanan"]
    C --> D["AI mengisi formulir"]
    D --> E["Program memeriksa<br>dan menghitung"]
    E --> F["Kartu: Setujui, Ubah, Tolak"]
    F --> G["Jadwal, daftar masak, tagihan,<br>penjualan, Excel"]
```

1. **Pesan masuk.** Program memeriksa tanda tangan webhook. Pesan dari nomor yang tidak terdaftar diabaikan tanpa disimpan.
2. **Jeda dan pengelompokan.** Bot menunggu sekitar 8 detik tanpa pesan baru dari nomor yang sama, karena satu pesanan sering datang terpotong. Bila ada beberapa pesan, AI mengelompokkan nomor pesan per pesanan dan program memeriksa pembagiannya. Rentetan yang tidak berhenti tetap diproses setelah sekitar 20 detik.
3. **Pembacaan.** Gemini membaca teks, suara, atau foto dan mengisi formulir terstruktur. Tiap isian wajib membawa bukti: potongan kata persis dari pesan.
4. **Pemeriksaan.** Program memeriksa bukti, tanggal, hitungan, pesanan ganda, dan menu. Hal yang meragukan ditandai dan ditanyakan, tidak ditebak.
5. **Kartu.** Bot mengirim kartu dengan tombol **Setujui**, **Ubah**, **Tolak**. **Tidak ada yang tersimpan sebelum pemilik menyetujui.**
6. **Tersimpan.** Pesanan masuk ke jadwal, daftar masak, tagihan, penjualan, dan unduhan Excel. Bot juga mengirim teks siap teruskan untuk pelanggan, terpisah dan tanpa tautan.

## Pembagian peran

| Peran | Tugas |
|---|---|
| **AI** (Gemini 3.5 Flash) | Membaca pesan, suara, dan foto menjadi formulir terstruktur. Untuk pertanyaan pemilik, hanya mengubahnya menjadi formulir pencarian. Mengelompokkan pesan per pesanan. |
| **Program** | Memeriksa isian, menghitung total, DP, sisa, dan rekap, mencari data, dan menyusun **semua** balasan dari templat. |
| **Pemilik** | Memutuskan: Setujui, Ubah, atau Tolak. |

AI tidak menulis balasan bebas, tidak menghitung uang, tidak menyimpan data, dan tidak mengirim apa pun ke pelanggan. Keluarannya hanya formulir JSON yang bentuknya dipaksa (zod, strict) lalu diperiksa program.

### Kapan AI dipanggil

| Kejadian | Panggilan AI |
|---|---|
| Satu pesan teks, suara, atau foto | 1 |
| Beberapa pesan dalam satu jendela | 1 untuk pembacaan tiap pesanan, ditambah 1 untuk mengelompokkan |
| Ketuk Setujui, Ubah, atau Tolak, mengetik "ya", `hari ini`, `web` | 0 |
| Suara berisi satu kata seperti "setujui" | 1 (perlu transkrip) |

Pembacaan pesanan baru yang saling bebas berjalan bersamaan (bawaan 4, atur dengan `PEMROSESAN_PARALEL` antara 1 dan 8). Menyimpan draf dan mengirim kartu tetap berurutan.

## Yang bisa dilakukan lewat WhatsApp

### Mencatat pesanan
- Dari **teks**, **voice note** (Indonesia dan Jawa), dan **foto nota**. Kartu dari suara atau foto diberi catatan "periksa angka dan tanggal".
- **Beberapa pesanan sekaligus.** Tiga pesan beruntun dengan bentuk berbeda (misalnya suara, foto nota, teks terusan) menjadi tiga kartu terpisah. Potongan satu pesanan yang datang terpisah digabung menjadi satu kartu. Satu pesan yang memuat beberapa pesanan sekaligus dijawab dengan permintaan mengirimnya satu per satu.
- **Harga dari pesan atau nota** dipakai untuk pesanan itu dan ditandai bila beda dari daftar menu.
- **Menu di luar daftar** dicatat dengan harga dari pesan. Bila harga tidak disebut, bot menanyakannya.
- **Tanggal diperiksa.** "Minggu tanggal 7" ditolak karena 7 Des hari Senin dan bot menanyakan yang benar. "Lusa tanggal 6" yang bertentangan juga ditandai. Tanggal yang sudah lewat tidak diterima diam-diam.
- **Pesanan ganda** (mirip pesanan yang sudah ada) dan **nama sama dengan alamat berbeda** diberi peringatan dan saran pembeda, misalnya "Bu Rina Kaliurang".
- **Kapasitas masak harian.** Bila pemilik mengisi batas harian, kartu memberi peringatan saat total hari itu melewatinya. Peringatan tidak memblokir.

### Mengubah catatan (selalu lewat kartu lama menjadi baru)
- **Ubah pesanan:** jumlah, menu, tanggal, jam, cara kirim, alamat. Kartu hanya menampilkan yang berubah, dengan nilai lama dicoret dan nilai baru ditebalkan, beserta total dan sisa.
- **Batalkan pesanan.** Pembayaran yang sudah masuk tidak dihapus dan dicatat sebagai perlu dikembalikan.
- **Catat pembayaran** dan kabar bayar ("sudah transfer 200rb", "lunas"). Kabar bayar untuk pesanan yang sudah lunas dijawab apa adanya, tanpa kartu.
- **Tandai selesai** ("pesanan Bu Rina sudah diantar"). Pesanan selesai tidak bisa diubah atau dibatalkan, tetapi pembayarannya masih bisa dicatat. Pesanan bertanggal mendatang ditolak, dan pesan seperti "sudah transfer" atau "selesai dimasak" tidak salah dibaca sebagai selesai.
- **Ubah data pelanggan** (alamat, telepon, nama lain) dan **menu** (harga baru, tambah menu, nonaktifkan). Perubahan harga hanya berlaku untuk pesanan baru; pesanan lama tetap.
- **Koreksi langsung** setelah kartu, misalnya "bukan 20, 25" atau "jamnya ganti 11".
- **Geser-balas** (reply) pada kartu tertentu menunjuk kartu itu, walau beberapa kartu sedang menunggu. Balasan pada kartu lama tetap mengenai kartu yang benar.
- **Menyetujui** bisa dengan tombol, mengetik "ya" atau "setujui", atau voice note satu kata. Pesan terusan, kalimat bertanda tanya ("setuju?"), dan kata berisi angka bukan keputusan. Bila beberapa kartu menunggu, bot meminta mengetuk tombol pada kartu yang dimaksud.

### Bertanya
AI hanya mengubah pertanyaan menjadi formulir pencarian. Program mencari di database yang sama dengan web dan menjawab dari templat, sehingga angka bot sama dengan web.

| Jenis | Contoh |
|---|---|
| Isi pesanan | "Bu Rina kemarin pesan apa?", "pesanan Sabtu apa saja?" |
| Jadwal | "besok ada kiriman apa?" |
| Daftar masak | "besok masak apa saja?" |
| Uang masuk | "uang masuk hari ini?" |
| Tagihan | "siapa yang belum bayar?", "tagihan Bu Rina" (disertai teks tagihan siap diteruskan) |
| Penjualan | "penjualan bulan ini?", "menu terlaris?", "pelanggan terbesar?" |
| Pelanggan dan menu | "alamat Bu Rina?", "harga Paket A?", "menu apa saja?" |
| Belum dicek, riwayat, Excel | "yang belum dicek apa saja?", "riwayat pesanan Bu Rina", "minta excel" |

Pertanyaan laba dijawab dengan penjelasan bahwa biaya bahan belum dicatat. Perubahan yang belum didukung lewat chat diarahkan ke web.

### Perintah singkat
`hari ini` untuk jadwal, `web` atau `rekap` untuk tautan masuk dasbor.

### Beberapa nomor
Satu usaha bisa mendaftarkan beberapa nomor (pemilik dan tim). Kartu dikirim ke nomor pengirimnya dan hanya bisa diputuskan oleh pengirim itu. Nomor lain diabaikan.

## Tampilan pesan bot

Tiap pesan diawali judul jenis dengan huruf kapital tebal, isi dipisah per blok, dan baris terakhir (miring) menyebut yang perlu dilakukan pemilik. Contoh kartu perubahan:

```text
*PERUBAHAN · Bu Rina*
Pesanan *Minggu, 6 Des*

Paket A: ~20~ → *25 box*
Total: ~Rp700.000~ → *Rp875.000*
Sisa: ~Rp200.000~ → *Rp375.000*

Yang lain tetap.

_Periksa, lalu ketuk tombol._
```

Jenis pesan: PERLU DICEK, PERUBAHAN, PERLU JAWABAN, TERSIMPAN, DIBATALKAN, SELESAI, DIBUANG, TIDAK DIPROSES, serta judul jawaban seperti DAFTAR MASAK atau TAGIHAN. Data pengguna dibersihkan dari tanda format WhatsApp sebelum dimasukkan ke teks.

## Pemeriksaan oleh program

- Setiap isian harus punya bukti: potongan persis dari pesan atau transkrip.
- Hitungan total, DP, dan sisa dilakukan program, bukan AI.
- Tanggal: kecocokan hari dan tanggal, tanggal lewat, petunjuk tanggal yang bertentangan.
- Pesanan ganda, menu di luar daftar, angka yang tidak terpakai, nama sama beda orang, kapasitas harian.
- Sasaran ubah, batal, bayar, dan selesai dicari program. Bila tidak jelas, bot bertanya.
- Kartu versi lama tidak bisa menyetujui isi yang sudah berubah. Setujui dua kali, atau web dan WhatsApp bersamaan, menghasilkan satu pesanan.
- "ya" yang masuk sebelum kartu terkirim tidak menyimpan pesanan.
- Setiap pesan mendapat balasan yang berarti. Bot tidak pernah diam, dan kegagalan kirim membuat pesan bisa diulang.

## Yang bisa dilakukan lewat web

| Menu | Fungsi |
|---|---|
| **Hari ini** | Ringkasan hari, daftar masak, perlu tindakan, dan kapasitas masak bila diisi |
| **Perlu dicek** | Kartu yang menunggu, lengkap dengan bukti kutipan dari pesan; ubah, setujui, atau tolak |
| **Tambah** | Tempel teks (maksimal 2.000 karakter) atau unggah rekaman WAV dan foto JPEG, PNG, atau WebP (maksimal 5 MB) |
| **Pesanan** | Daftar dan detail; ubah, catat pembayaran, **tandai selesai**, batalkan; salin teks tagihan |
| **Penjualan** | Omzet, uang masuk, belum dibayar, grafik enam bulan, tagihan terbesar |
| **Pelanggan** | Daftar dan data pelanggan |
| **Menu dan harga** | Menu, harga, satuan, alias, aktif atau nonaktif |
| **Pengaturan** | Profil usaha, status sambungan WhatsApp, kapasitas masak per hari |
| **Excel** | Unduhan tiga lembar: Daftar pesanan, Daftar masak, Pembayaran dan sisa |

Tampilan dirancang untuk layar ponsel (diperiksa pada lebar 390 px). Bot dan web memakai layanan bisnis yang sama.

### Masuk
Pemilik masuk lewat tautan dari bot (ketik `web`): berlaku 30 menit, lalu sesi 7 hari. Akun demo juga bisa dimasuki dengan kode demo.

## Keamanan dan privasi

- Tanda tangan webhook (HMAC) diverifikasi. `event_id` unik per pesan. Pesan dari nomor tidak terdaftar diabaikan tanpa disimpan.
- Setiap kueri dibatasi ke akun usaha lewat satu pembantu kueri. Row Level Security aktif di semua tabel tanpa kebijakan (akses hanya dari server).
- Berkas voice note dan foto tidak disimpan di server aplikasi. Teks dan transkripnya tersimpan sebagai bukti pesanan.
- Pesan di luar urusan pesanan ditolak (termasuk permintaan membuat kode atau pertanyaan umum). Isi pesan diperlakukan sebagai data, bukan perintah. Panjang pesan dibatasi, dan pemakaian AI dibatasi per akun per jam (`BATAS_AI_PER_JAM`, bawaan 60).
- Tidak ada hapus permanen untuk data uang. Semua perubahan tercatat di riwayat pesanan.
- Bot tidak pernah mengirim pesan ke pelanggan. Teks untuk pelanggan diteruskan sendiri oleh pemilik.
- Kebijakan privasi: `/privasi`.

## Teknologi

| Lapisan | Yang dipakai |
|---|---|
| Web dan server | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4, shadcn/ui |
| Data | PostgreSQL 17 (Supabase), Sequelize 6 dengan migrasi, Row Level Security |
| AI di produk | Google Gemini 3.5 Flash lewat `@google/genai`, keluaran JSON berskema |
| WhatsApp | WhatsApp Cloud API (Meta). Adaptor Kirimdev tersedia sebagai pilihan |
| Lain-lain | zod, ExcelJS, Recharts, Vitest, ESLint |
| Server | Ubuntu 24.04, Nginx, HTTPS, PM2, Node.js 24 |

## Struktur folder

| Folder | Isi |
|---|---|
| `app/` | Halaman dan route handler (tipis: sesi, zod, panggil layanan, balas) |
| `components/` | Komponen antarmuka per area |
| `lib/layanan/` | Aturan usaha dan kueri, dipakai web dan WhatsApp. Status bayar dan sisa dihitung di sini saja |
| `lib/proses/`, `lib/periksa/` | Penyapu pesan, pemilah, pembuat draf, persetujuan, dan pemeriksaan |
| `lib/ai/`, `lib/wa/`, `lib/db/` | Gemini, WhatsApp (klien, templat pesan), database |
| `lib/kontrak/` | Skema dan tipe bersama |
| `db/` | Migrasi, model, data contoh |
| `scripts/uji-e2e/` | Uji ujung ke ujung dan uji beban |
| `eval/` | Pengukuran ketepatan pembacaan AI |
| `docs/` | Spek, data uji, panduan deploy |
| `.agents/skills/`, `.claude/skills/` | Skill proyek untuk agen AI (tampilan, teks Indonesia, backend, Postgres) |

## Menjalankan di laptop

Butuh Node.js 24 dan PostgreSQL (versi 16 atau lebih baru; proyek Supabase juga bisa).

```bash
npm ci
cp .env.example .env.local   # isi nilainya, jangan dikomit
npm run db:migrate
npm run db:seed              # sekali saja; butuh SEED_OWNER_WA dan SEED_BASE_DATE
npm run dev
```

Konfigurasi utama (daftar lengkap di `.env.example`):

| Variabel | Fungsi |
|---|---|
| `DATABASE_URL`, `SESSION_SECRET`, `APP_URL` | Database, penandatangan sesi, alamat aplikasi |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Kunci dan model Gemini |
| `WA_PENYEDIA` | `meta` atau `kirimdev`. Untuk Meta: `META_WA_TOKEN`, `META_WA_PHONE_NUMBER_ID`, `META_APP_SECRET`, `META_VERIFY_TOKEN`; alamat webhook `/api/webhooks/meta` |
| `SWEEPER_ENABLED` | `on` menjalankan penyapu pesan di dalam server |
| `BATAS_AI_PER_JAM` | Batas panggilan AI per akun per jam (bawaan 60) |
| `PEMROSESAN_PARALEL` | Jumlah pesanan yang dibaca AI bersamaan, 1 sampai 8 (bawaan 4) |
| `DEMO_ACCESS_CODE`, `SEED_OWNER_WA`, `SEED_BASE_DATE` | Akun demo dan data contoh |

`npm run reset-demo` mengembalikan data contoh Dapur Bu Sari. `npm run tambah-nomor` mendaftarkan nomor tim. Panduan deploy ada di `docs/runbook-deploy.md`.

> **Awas:** `.env.local` bisa menunjuk ke database yang berisi data hidup. Jangan menjalankan migrasi, seed, reset-demo, atau uji ujung ke ujung tanpa lebih dulu mengatur `DATABASE_URL` ke database lokal.

## Pengujian

```bash
npm run typecheck && npm run lint && npm test
```

- **Uji otomatis:** lebih dari 1.300 uji Vitest (113 berkas), termasuk uji hitung kueri untuk jalur banyak baris, isolasi akun, kartu lama, dan percobaan ulang.
- **Uji ujung ke ujung** (`npm run uji:e2e`): webhook bertanda tangan, penyapu, Gemini sungguhan, balasan WhatsApp yang ditiru di dalam proses, dan pemeriksaan database. Mencakup pesanan, ubah, bayar, batal, selesai, data pelanggan dan menu, banyak kartu sekaligus, tiga pesan beruntun berbeda bentuk, kegagalan kirim, balapan antara web dan WhatsApp di Postgres nyata, serta uji beban. Skrip menolak berjalan bila `DATABASE_URL` bukan lokal. Perlu kunci Gemini dan Postgres lokal.
- **Pengukuran ketepatan AI** (`npm run eval`) memakai contoh sintetis buatan tim di `docs/data`. Hasil uji internal, satu putaran, 15 contoh teks, tanggal 5 Desember 2026: jenis pesan, menu, jumlah, jam, cara kirim, status bayar, dan nominal benar pada 15 dari 15; tanggal benar pada 13 dari 15. Rekaman suara (Indonesia dan Jawa), foto nota, dan tangkapan layar chat buatan tim (38 berkas) terbaca semuanya tanpa gagal baca. Ini bukan angka akurasi umum dan belum diuji pada pesan pelanggan nyata.

## Batasan prototipe

- Demo memakai nomor uji resmi Meta, sehingga hanya nomor yang didaftarkan yang bisa berkirim pesan.
- Belum ada pendaftaran mandiri untuk usaha baru. Peran admin dan pengingat otomatis belum ada.
- **Kecepatan bergantung pada Gemini.** Satu pesan menghasilkan kartu sekitar 15 sampai 20 detik setelah dikirim (jeda tunggu 8 detik ditambah pembacaan AI sekitar 6 detik). Sebelas pesan campuran selesai dalam sekitar 30 detik saat Gemini normal, dan sekitar 2 menit saat Gemini sedang lambat (uji internal).
- AI bisa keliru, misalnya membaca "Ya" terusan sebagai pesanan baru. Karena itu semua perubahan lewat kartu dan persetujuan pemilik.
- Beberapa kasus langka diketahui dan diterima: pesanan yang potongannya terpisah lebih dari 20 detik bisa menjadi dua kartu, dan kartu lama bisa hidup lagi bila pencatatan ID kartu gagal tepat sebelum pesanan diubah di web.
- Penyapu berjalan di satu proses dan memproses usaha berurutan. Belum diuji beban untuk banyak usaha sekaligus.
- Model AI cadangan belum dibuat. Bila Gemini gagal, bot menjawab bahwa pesan belum bisa dibaca.
- Ketepatan voice note berbahasa Jawa baru diuji pada contoh kecil.
- Biaya bahan belum dicatat, sehingga bot menjawab penjualan, bukan laba.

## Dibangun dengan bantuan AI

Koordinasi memakai Orca: setiap agen AI bekerja di cabang git terpisah, hasilnya diperiksa (uji, typecheck, lint) sebelum digabung. Keputusan produk tetap di tangan tim.

| Model | Peran |
|---|---|
| Claude Sonnet 5.5, Opus 5.5, dan Fable 5.2 (Claude Code) | Koordinasi, perencanaan, penulisan kode, alat uji ujung ke ujung |
| GPT-6.2 Sol dan Astra (Codex) | Penulisan fitur inti, tinjauan silang |
| Gemini 4 Hydrogen dan Neon | Tugas antarmuka, tinjauan perubahan, uji celah |

Perubahan penting ditinjau model dari keluarga yang berbeda dengan penulisnya, dan tinjauan itu menemukan banyak masalah nyata yang diperbaiki sebelum penayangan. Dua percobaan percepatan yang lebih luas ditahan tinjauan dan tidak dipakai; yang tayang hanya revisi kecil yang lolos tinjauan. Aturan kerja agen ada di `AGENTS.md` dan skill proyek di `.agents/skills`.

## Yang disiapkan sebelum sprint

Sesuai peraturan sprint, kode produk ditulis mulai 5 Desember 2026. Yang sudah ada sebelumnya:

- Dokumen spek, desain, data uji, dan arahan agen (komit sebelum sprint, tanpa kode produk), disusun dengan bantuan AI.
- Server VPS, Nginx, HTTPS, dan subdomain, tanpa kode aplikasi.
- Proyek Supabase kosong, akun dan nomor WhatsApp, serta kunci API.
- Validasi awal dengan satu usaha katering rumahan.
