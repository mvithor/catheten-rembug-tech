---
type: catatan
area: kompetisi
status: draf
created: 2026-12-05
updated: 2026-12-05
tags: [hackathon, cathetin, spek, indeks]
---

# CATHETEN Spek 00 Indeks

Spek sprint CATHETEN. Induk: [[Jogja AI Innovation Sprint 2026]]. **Sumber asli ada di folder vault ini.** Koordinator Utama menyalinnya apa adanya ke `docs/spek/` di repo, dan worker membaca salinan itu. Perubahan hanya oleh Utama: ubah di sini, salin ulang, komit.

| No | Catatan | Kontrak | Pembaca |
|---|---|---|---|
| 01 | [[CATHETEN Spek 01 Rencana Fase]] | | semua |
| 02 | [[CATHETEN Spek 02 Data dan Relasi]] | K1 | Backend, DevOps, Frontend |
| 03 | [[CATHETEN Spek 03 Ekstraksi AI]] | K2 | Backend |
| 04 | [[CATHETEN Spek 04 WhatsApp]] | K4 | Backend, DevOps |
| 05 | [[CATHETEN Spek 05 API Web dan Masuk]] | K3, K5 | Backend, Frontend |
| 06 | [[CATHETEN Spek 06 Format Data Demo dan Lingkungan]] | K6, K7, K8 | semua |
| 07 | [[CATHETEN Spek 07 Backend]] | | Backend |
| 08 | [[CATHETEN Spek 08 Frontend Web]] | | Frontend |
| 09 | [[CATHETEN Spek 09 DevOps]] | | DevOps |
| 10 | [[CATHETEN Spek 10 Prompt Koordinator]] | | Utama saja, tidak disalin ke repo |
| 11 | [[CATHETEN Spek 11 Naskah Voice Note]] | | tim |

## Status Fase 0a (5 Des)

- [x] Kontrak K1 sampai K8 dan spek per peran ditulis.
- [x] Naskah voice note ditulis. Perekaman oleh tim (Fase 0b).
- [x] Repo GitHub `mvithor/catheten-rembug-tech` dibuat 5 Des, masih **privat** dan kosong. Remote `origin` terpasang di repo lokal.
- Aturan panitia (5 Des): repo **harus publik**; push ke `main` **hanya di lokasi acara** (first commit, komit siang, komit sore); boleh bekerja di luar jam hackathon sampai code freeze.
- [x] **First commit di-push Sabtu 5 Des 09.31** atas kabar pengguna: repo sudah **publik**, `main` di GitHub = `48608d1` (dokumen pra-sprint saja, 4 komit). Push berikutnya: siang, sore, dan akhir. Jadwal dan daftar pindai: bagian 8 pada Spek 01.
- [ ] Keputusan 6 (izin push, deploy, webhook): menunggu.

## Belum diuji

Payload nyata Kirimdev (suara, terusan, tombol), model Gemini yang tersedia di kunci tim, format audio WhatsApp ke Gemini, dan lama satu siklus pesan sampai kartu. Semuanya baru bisa diuji setelah 09.40.
