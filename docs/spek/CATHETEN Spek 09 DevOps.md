---
type: keputusan
area: kompetisi
status: draf
created: 2026-12-05
updated: 2026-12-05
tags: [hackathon, cathetin, spek, devops, deploy]
---

# CATHETEN Spek 09 DevOps

Untuk Koordinator DevOps. Wajib baca: `AGENTS.md`, [[CATHETEN Spek 01 Rencana Fase]], [[CATHETEN Spek 04 WhatsApp]], [[CATHETEN Spek 06 Format Data Demo dan Lingkungan]]. Kembali ke [[CATHETEN Spek 00 Indeks]].

## Batas

Boleh: `deploy/**`, `next.config.ts` (persetujuan Utama), `.env.example`, `docs/runbook-*.md`, dan kerangka awal proyek di Fase 1. Push, deploy, dan tindakan di server hanya sesuai izin yang diteruskan Utama. Alamat server dan akses diberikan Utama, tidak ditulis di repo.

## Keadaan 5 Des dini hari

Server Ubuntu 24.04 (2 vCPU, RAM sekitar 2 GB, swap 2 GB), Node 24, npm 11, pm2, nginx ke port 3000, HTTPS aktif di `catheten.abseninaja.com`, ffmpeg. Database Supabase Postgres 17 lewat session pooler, SSL wajib, kosong. Kunci Gemini dan Kirimdev ada di berkas env server. Webhook belum dibuat.

## Tugas per fase

| Kode | Fase | Tugas | Selesai bila |
|---|---|---|---|
| OPS-1 | 1, sampai 10.00 | `create-next-app` (TypeScript, App Router, Tailwind), `shadcn init`, dependensi: sequelize, pg, pg-hstore, sequelize-cli, zod, klien Gemini resmi, pustaka xlsx. Kerangka folder, skrip, `.env.example`, `output: standalone`. **Jangan menimpa `.gitignore`, `AGENTS.md`, `CLAUDE.md`, `DESIGN.md`, dan isi `docs/`**: bila `create-next-app` membuat `.gitignore` sendiri, gabungkan dengan yang ada, jangan ganti. Sebelum komit fondasi, jalankan `git status` dan pastikan tidak ada berkas env atau rekaman ikut. Cabang `sprint`, basis worktree Orca ke `sprint` | Komit fondasi, `build` lolos |
| OPS-2 | 1, sampai 10.40 | `/api/sehat` (cek database), skrip deploy, deploy pertama, ganti nama variabel `KIRIMCHAT_*` ke `KIRIMDEV_*`, ambil `PHONE_ID`, pilih `GEMINI_MODEL` | Alamat publik menjawab 200 |
| OPS-3 | 1 sampai 2 | Buat langganan webhook setelah rute penyaring ter-deploy. *Secret* langsung ditulis ke berkas env server tanpa ditampilkan | Pesan dari nomor acak tidak menambah baris |
| OPS-4 | 2 | Uji kirim teks dan tombol ke HP pemilik. Catat bentuk nyata payload tombol, suara, dan pesan terusan ke Spek 04 | Contoh payload tercatat tanpa data pribadi |
| OPS-5 | 3 | Deploy 14.30 dan 15.20, cek alur demo | Daftar cek Spek 01 bagian 6 butir 1 sampai 9 |
| OPS-6 | 4 | Deploy, video cadangan pertama, uji `reset-demo` | Video tersimpan |
| OPS-7 | 6 dan 7 | Deploy terakhir sebelum 09.45, video 2 menit | Terkumpul sebelum 10.50 |

## Runbook deploy

1. `npm run build` di laptop.
2. Kirim `.next/standalone`, `.next/static`, dan `public` ke folder rilis di server dengan rsync.
3. Muat variabel dari berkas env server, `pm2 reload catheten` (pertama kali `pm2 start server.js --name catheten`, lalu `pm2 save`).
4. Migrasi dijalankan dari laptop (`db:migrate`).
5. Periksa `/api/sehat` dan `pm2 logs`.
6. Gagal: kembali ke folder rilis sebelumnya.

## Perangkat demo

Cermin layar HP ke laptop (scrcpy, kabel), hotspot cadangan, dua HP (pelanggan dan pemilik terdaftar), pengisi daya, video cadangan di laptop.
