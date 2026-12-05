# Runbook deploy

Alamat server dan akses tidak ditulis di repo. Isi `DEPLOY_HOST` di terminal sendiri.

## Deploy

1. Di cabang `sprint` yang bersih: `npm install`, `npm run typecheck`, `npm run lint`, `npm test`.
2. Bila ada migrasi baru: `npm run db:migrate` dari laptop.
3. `DEPLOY_HOST=pengguna@server deploy/kirim.sh`. Skrip membangun, mengirim rilis, memuat ulang pm2, lalu memeriksa `/api/sehat`.
4. Periksa alamat publik `/api/sehat` dan `pm2 logs catheten`.
5. Jalankan cek alur demo (Spek 01 bagian 6).

## Kembali ke rilis sebelumnya

`DEPLOY_HOST=pengguna@server deploy/kirim.sh kembali`

Migrasi tidak ikut dibatalkan.

## Di server

- Rilis: `~/apps/releases/<waktu>-<komit>`, tiga terbaru disimpan. `~/apps/current` menunjuk yang aktif.
- Variabel: `~/apps/catheten.env` (izin 600), dimuat lewat `node --env-file`. Setelah mengubahnya, jalankan `pm2 reload catheten`.
- Proses pm2: `catheten`, satu instance, hanya mendengar di 127.0.0.1:3000 di belakang nginx.
