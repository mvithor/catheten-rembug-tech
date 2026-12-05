---
type: keputusan
area: kompetisi
status: draf
created: 2026-12-05
updated: 2026-12-05
tags: [hackathon, cathetin, spek, rencana, koordinator]
---

# CATHETEN Spek 01 Rencana Fase

Acuan semua koordinator dan worker. Disusun agen product manager, ditinjau Koordinator Utama. Mengalahkan catatan rencana yang lebih lama; untuk tampilan, `DESIGN.md` yang berlaku. Kembali ke [[CATHETEN Spek 00 Indeks]].

## 1. Tujuan dan alur demo

Satu alur berjalan langsung tanpa galat. Pemilik meneruskan chat pesanan ke kontak CATHETEN; dalam sekitar 15 detik bot membalas kartu bertombol; yang kurang ditanyakan dan jawaban memperbarui kartu. Voice note Jawa menjadi kartu; jam dari "sore" disarankan. Setujui dibalas "Tersimpan" dengan tautan. Web Hari ini menampilkan daftar masak, kiriman, status bayar, dan perlu tindakan. Perlu dicek bisa menyetujui dari web. Pesanan menampilkan tabel, detail, riwayat. Excel terunduh. Perintah "hari ini" membalas jadwal dan status bayar. Pengirim tak terdaftar tidak disimpan dan tidak dibalas.

## 2. Komando

| Koordinator | Peran | Folder |
|---|---|---|
| Utama | Satu-satunya yang bertanya ke pengguna. Kontrak, slot, penggabungan, push dan deploy sesuai izin | `docs/`, `AGENTS.md`, `DESIGN.md` |
| Backend | Webhook, AI, pemeriksaan, transaksi, API, Excel, perintah WhatsApp | Spek 07 |
| Frontend Web | Semua layar, HP dan laptop | Spek 08 |
| DevOps | Fondasi, deploy, webhook, uji ujung ke ujung, perangkat demo | Spek 09 |

- Berkas bersama diubah lewat permintaan ke Utama: `lib/kontrak/**`, migrasi setelah dikunci, `package.json`, lockfile, `next.config.ts`, `tsconfig.json`, `AGENTS.md`, `docs/spek/**`.
- Semua pertanyaan, izin, dan keputusan lewat Utama.
- Worker Codex paling banyak 2 serentak untuk semua koordinator: Slot A Backend, Slot B Frontend. DevOps meminjam lewat Utama.
- Peninjau: Claude `claude-sonnet-5-5` high, dua kali (14.30 dan Minggu 08.45).
- **Tugas ringan** boleh memakai Gemini: `--agent antigravity --model gemini-4-hydrogen-high --effort high`, paling banyak satu per koordinator, di luar slot Codex. Spek diawali "Baca AGENTS.md lebih dulu". Ringan = halaman sederhana (Pelanggan, Menu, Pengaturan, halaman "Segera"), data contoh, teks antarmuka dan bot, README dan dokumen. **Bukan untuk** webhook, transaksi, isolasi akun, migrasi, adapter AI, masuk, deploy, atau apa pun yang menyentuh kunci atau server. Hasilnya tetap diverifikasi koordinator.
- **Penulis Claude** (izin pengguna Sabtu 09.50): `--agent claude --model claude-sonnet-5-5 --effort high`. Satu per koordinator Backend dan Frontend, di luar slot Codex. Jatah Claude tidak membatasi (pengguna punya banyak akun).
- **Agar tidak saling menimpa:** tiap penulis (Codex, Claude, Gemini) punya worktree sendiri dan daftar berkas yang **tidak beririsan** dengan penulis lain yang sedang berjalan, ditulis di speknya. Frontend membagi per area rute dan `components/<area>/`; komponen bersama dan rangka hanya dikerjakan satu penulis pada satu waktu dan harus tergabung dulu sebelum yang lain memakainya. Backend membagi per folder `lib/<modul>` dan rute. Berkas bersama tetap lewat Utama.
- Kode tulisan Claude ditinjau Codex atau Gemini, bukan Claude.
- **Jatah hampir habis** (sekitar 85% jendela 5 jam, atau diperintah Utama): worker mengomit pekerjaan yang ada (komit "wip:" boleh di cabang tugas), koordinator mengirim keadaan 5 baris ke Utama, lalu berhenti. Utama mencatatnya, pengguna mengganti akun, lalu dilanjutkan. Codex hanya satu akun: paling banyak 2 serentak, dan bila habis pekerjaannya dialihkan ke Claude atau Gemini.
- Komit berbahasa Indonesia tanpa baris atribusi. Worker tanpa push, tanpa `--no-verify`, tanpa subagen.

Laporan ke Utama, paling banyak 5 baris:
```
[BE|FE|OPS] Fase n | HIJAU/KUNING/MERAH
Selesai: ... | Komit: <hash> di <cabang>
Uji: <perintah> -> <hasil>, tsc, lint
Menghambat: ... | Butuh keputusan: ... (dengan default)
```

## 3. Jadwal dan fase

| Fase | Waktu | Backend | Frontend | DevOps | Lulus |
|---|---|---|---|---|---|
| 0a | Sabtu dini hari | | | | Spek dan kontrak dikomit (Utama) |
| 0b | 06.30 sampai 07.30 | | | | Voice note direkam, perangkat siap (pengguna dan tim) |
| 0c | 08.00 sampai 09.40 | | | | Briefing diikuti, panitia ditanya, 09.30 koordinator diluncurkan. Belum ada kode |
| 1 | 09.40 sampai 10.40 | BE-1, BE-2 | FE-1 | OPS-1, OPS-2 | `/api/sehat` 200, migrasi dan seed jalan, navigasi tampil |
| 2 | 10.40 sampai 12.00 | BE-3, BE-4 | FE-2 | OPS-3, OPS-4 | Teks diteruskan menjadi draf di produksi |
| 3 | 13.10 sampai 15.45 | BE-5, BE-6 | FE-3 | OPS-5 | Alur inti sampai "Tersimpan" dan Hari ini (check-in) |
| | 15.45 sampai 16.30 | | | | Check-in. Tanpa penggabungan atau deploy berisiko |
| 4 | 16.30 sampai akhir sesi 3 | BE-7, BE-8 | FE-4 | OPS-6 | Voice note, "hari ini", Pesanan, Tambah, Excel |
| 5 | Sabtu malam (diizinkan panitia), selesai paling lambat 23.00. Komit tetap lokal, di-push Minggu di lokasi | BE-9, BE-10 | FE-5 | | Setiap menu berisi atau "Segera" |
| 6 | Minggu 08.40 sampai 09.45 | perbaikan | perbaikan | OPS-7 | 09.30 gabung dan deploy terakhir, **09.45 beku fitur** |
| 7 | 09.45 sampai 10.50 | galat saja | galat saja | video | Repo, video 2 menit, deck 5 slide terkumpul sebelum 11.00 |
| 8 | 11.00 sampai tampil | | | | Latihan pitch 7 menit dua kali, `reset-demo` 12.15 dan 10 menit sebelum tampil |

Bila rundown bergeser, gerbang bergeser sama lamanya. Bila Fase 5 tertunda, P2 dikerjakan di Fase 6 dan P3 diberi "Segera". Bila Fase 3 belum lulus pukul 15.30, check-in memakai yang ada dan voice note menjadi prioritas pertama Fase 4.

## 4. Cabang

`main` = hanya yang dipublikasikan ke GitHub, diperbarui Utama saat push di lokasi acara (bagian 8). `sprint` = integrasi dan sumber deploy ke server, dibuat di OPS-1. `tugas/<gerbang>-<nama>` = worker, berbasis `sprint`. Cabang `sprint` dan `tugas/*` tidak pernah di-push.

- `sprint` berada di worktree integrasi tersendiri. DevOps bekerja di sana (fondasi, berkas deploy). Backend dan Frontend punya worktree koordinator masing-masing; worker mereka memakai worktree sendiri berbasis `sprint`.
- **Hanya Koordinator Utama yang menggabungkan cabang tugas ke `sprint`.** Koordinator mengirim hash komit yang sudah diverifikasi, lalu Utama menggabungkan dan memberi tahu semua. Sebelum mulai tugas baru, ambil `sprint` terbaru.

## 5. Prioritas

| P | Isi | Bila waktu habis |
|---|---|---|
| P0 | Webhook berpenyaring, kartu, Setujui dan Tolak, rangka, masuk, Hari ini, Perlu dicek | Tidak boleh dipotong |
| P1 | Voice note, menjawab draf, saran jam, "hari ini", Pesanan, Tambah teks, Excel | Rekam suara di web "Segera" |
| P2 | Ubah pesanan, Catat pembayaran, teks tagihan, Penjualan | "Segera" per tombol |
| P3 | Pelanggan, Menu, Pengaturan, saring tanggal, Urungkan | Baca saja atau "Segera" |
| Roadmap | Foto nota, untung bersih, kiriman pagi otomatis, mode otomatis | Deck |

## 6. Cek alur demo (setiap deploy)

1. `/api/sehat` 200, log bersih.
2. Nomor tak terdaftar: tidak ada baris baru, tidak ada balasan.
3. Kirim ulang webhook: tidak ada draf ganda.
4. Teks diteruskan: kartu tiba, isinya benar.
5. Pesan kurang info: ditanyakan, jawaban memperbarui kartu.
6. Voice note Jawa: kartu benar, "sore" menjadi saran bertanda ragu.
7. Setujui: balasan dan tautan; Hari ini bertambah.
8. Tolak: tidak masuk jadwal.
9. Setujui dari web: toast, lencana berkurang.
10. "hari ini" sama dengan web.
11. Pesanan: cari, detail; Excel terbuka.
12. 390 px tanpa gulir samping; 1440 px terbaca di proyektor.
13. Tidak ada menu mati, konsol bersih.
14. `reset-demo` mengembalikan data.

## 7. Keputusan

| # | Keputusan | Status |
|---|---|---|
| 1 | Tabel `payments` | Berlaku (default, 5 Des) |
| 2 | Tanpa Firebase: toast, segarkan 10 detik, WhatsApp | Berlaku |
| 3 | Jam samar disarankan program | Berlaku |
| 4 | Masuk lewat tautan bot dan kode demo | Berlaku |
| 5 | Nomor didaftarkan lewat data awal | Berlaku |
| 6 | Izin deploy ke server tiap gerbang, webhook aktif di nomor CATHETEN | **Disetujui pengguna, Sabtu 5 Des 09.32.** Push ke GitHub tetap menunggu kabar pengguna tiap kali |
| 7 | Repo GitHub `catheten-rembug-tech` | Dibuat privat 5 Des. **Panitia mewajibkan publik**; dibuka publik saat pengguna memberi kabar, sebelum push pertama |
| 8 | Push pertama (first commit) | Selesai Sabtu 09.31. Repo publik |

Jawaban panitia (5 Des): boleh bekerja di luar jam hackathon sampai code freeze; push ke `main` harus dilakukan di lokasi acara; repo harus publik. Masih ditanyakan: jam selesai sesi 3, Wi-Fi lokasi, apakah push Minggu pagi sebelum 11.00 boleh.

## 8. Push ke GitHub dan repo publik

Aturan panitia: push ke `main` hanya di lokasi acara. Hanya **Koordinator Utama** yang push, setelah pengguna memberi kabar. Koordinator lain dan worker tidak pernah push. Hanya `main` yang di-push.

| Push | Waktu (di lokasi) | Isi |
|---|---|---|
| 1. First commit | Saat pengguna memberi kabar, sebelum atau saat mulai sprint | Dokumen pra-sprint yang sudah dikomit lokal (spek, desain, data uji, arahan agen). Tanpa kode produk |
| 2. Komit siang | Sekitar 12.00, setelah Fase 2 | Fondasi dan pembacaan pesan |
| 3. Komit sore | Sekitar 16.00 sampai 16.30, setelah check-in | Alur inti tersambung |
| 4. Komit akhir (asumsi, perlu kepastian panitia) | Minggu sebelum 10.50 | Hasil akhir, termasuk komit Sabtu malam yang tersimpan lokal |

Sebelum setiap push, karena repo publik:
1. Utama menggabungkan `sprint` ke `main` secara lokal dan menjalankan `git status`.
2. Pindai berkas yang akan terbit: kunci API (pola `AIza`, `kdv_live`, `postgres://...@`), berkas env, jalur pribadi, nomor telepon, IP server, rekaman suara, isi pesan pelanggan.
3. Bila bersih dan pengguna setuju, `git push origin main`. Riwayat yang sudah terbit tidak boleh ditulis ulang.

Komit Sabtu malam disimpan lokal dan terbit pada push 4. Deploy ke server tidak terikat aturan push.

Pertanyaan ke panitia: jam selesai sesi 3, Wi-Fi lokasi, push Minggu sebelum 11.00.
