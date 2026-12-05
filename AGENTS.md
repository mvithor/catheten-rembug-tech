# AGENTS.md

CATHETEN: asisten pencatatan pesanan UMKM (katering rumahan) untuk Jogja AI Innovation Sprint 2026.
Stack: Next.js (App Router, TypeScript), Tailwind, shadcn/ui, Sequelize 6 + Supabase Postgres 17, Gemini API (utama), Claude API (cadangan teks/foto), Kirimdev (WhatsApp Cloud API), VPS (nginx, pm2).

## Spek sprint
Baca `docs/spek/` (indeks: berkas "00"; rencana fase: "01"), lalu spek peranmu. Spek mengalahkan dokumen lama; `DESIGN.md` mengalahkan untuk tampilan. Hanya Koordinator Utama yang mengubah `docs/spek/`.

## Aturan
- Kode produk dimulai 5 Des 2026 (aturan panitia). Sebelumnya hanya dokumen.
- Cabang: main = hanya yang dipublikasikan ke GitHub; sprint = integrasi dan sumber deploy; tugas/<gerbang>-<nama> = worker (lokal, tidak pernah di-push).
- Repo ini publik. Push ke main hanya oleh Koordinator Utama, di lokasi acara, sesuai jadwal di docs/spek. Sebelum push, berkas yang terbit dipindai: tanpa kunci, berkas env, jalur pribadi, nomor telepon, IP server, rekaman suara, atau isi pesan pelanggan.
- Komit semantik berbahasa Indonesia, tanpa baris atribusi atau Co-Authored-By. Tanpa push atau deploy tanpa izin.
- Jangan membaca atau mencetak .env*, kunci, atau kredensial. Jangan menulis jalur pribadi atau nomor telepon nyata ke berkas yang dikomit.
- Skema hanya lewat migrasi sequelize-cli, bukan sync().
- Semua kueri lewat pembantu ber-account_id. RLS menyala tanpa kebijakan di semua tabel.
- Webhook: verifikasi HMAC, event_id unik, abaikan pengirim tak terdaftar tanpa menyimpan isinya.
- Keluaran AI lewat zod dan validasi program; pemilik selalu memverifikasi.
- Tanpa N+1; jalur banyak baris diberi uji hitung kueri.
- Perintah: npm run dev | build | lint | test (diisi saat fondasi G0).

## Antarmuka (UI)
- Arah desain: baca `DESIGN.md` dulu. Itu sumber warna, huruf, ikon, menu, dan dial.
- Filter: skill `antislop` (inti) selalu dimuat untuk kerja UI, ditambah `antislop-ui`, `antislop-layoutmobile`, dan `antislop-human`. Teks Indonesia memakai `anti-slop-id`.
- Mode antislop untuk repo ini: **during**. Anggap ini pilihan sesi yang eksplisit; jangan bertanya mode lagi.
- Komponen dari shadcn/ui resmi (MIT). **Jangan memakai blok Pro shadcnblocks**: lisensinya melarang kode Pro di repo publik.
- Setiap tugas UI ditutup dengan laporan Delivery Gate antislop (PASS/FAIL per butir, dengan bukti).
- Semua menu harus punya tujuan nyata. Fitur yang belum dibangun tidak ditampilkan, atau diberi label "Segera" dan dinonaktifkan.

## Untuk worker
- Kerjakan hanya berkas dalam batas spek. Mulai dari uji, lalu komit lokal.
- Jangan push, jangan memakai --no-verify, jangan menonaktifkan hook atau penandatanganan Git, jangan membuat subagen.
- Setiap perintah uji memakai batas waktu dan daftar berkas eksplisit.
- Pembantu: baca skill yang disebut spek (.agents/skills atau .claude/skills, isinya sama).
- Laporan worker_done: (1) satu aturan dari berkas ini sebagai tanda sudah dibaca, (2) hash komit, (3) perintah dan angka uji asli, (4) hasil tsc --noEmit dan lint, (5) pilihan yang diambil sendiri, (6) utang, (7) skill yang dibaca dan butir yang dilewati beserta alasannya, (8) untuk tugas UI: laporan Delivery Gate antislop.
