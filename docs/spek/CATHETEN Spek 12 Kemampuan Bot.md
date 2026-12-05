---
type: keputusan
area: kompetisi
status: disetujui
created: 2026-12-05
updated: 2026-12-05
tags: [hackathon, cathetin, spek, chatbot]
---

# CATHETEN Spek 12 Kemampuan Bot

Disetujui pengguna Sabtu 5 Des ±20.10. Bot adalah "remote" dari web: setiap kemampuan memanggil `lib/layanan` yang sama dengan halaman web.

## Aturan yang tidak boleh dilanggar

1. AI hanya mengisi formulir (jenis perintah dan isian bertipe). AI tidak menulis jawaban, angka, atau total; tidak memutuskan.
2. Membaca dijawab dengan templat program + tautan masuk ke halaman terkait.
3. Tidak ada perubahan data tanpa kartu (nilai lama dan baru) dan Setujui.
4. Status bayar, sisa, total, rekap hanya dihitung di `lib/layanan`.
5. Sasaran tidak ditebak: tidak ada = dijawab tidak ada; banyak = daftar pilihan; mirip = disarankan "Maksudnya ...?", tidak dipilih otomatis.
6. Isian hanya dari isi pesan (bukti). Dari foto dan suara, tanggal, jumlah, dan nominal selalu ditandai untuk dicek (peringatan, tidak memblokir).
7. Hanya data akun pengirim; hanya nomor terdaftar; nomor asing diabaikan tanpa disimpan.
8. Bot tidak pernah mengirim ke pelanggan.
9. Tidak ada hapus permanen.
10. Setiap pesan dari nomor terdaftar mendapat tepat satu balasan berarti (kartu, jawaban, atau penjelasan). Tidak pernah diam.
11. Pagar luar topik, batas panjang, dan batas pemakaian tetap berlaku.

## Gelombang 0: kebenaran (skenario penerimaan)

Data contoh: pesanan aktif Bu Rina, Minggu 6 Des, Paket A 20, DP Rp500.000.

- **U1** Pesan "Bu Rina pesan Paket A 25 box Minggu jam 10" (nama sama, tanggal sama/kosong, isi beda) menjadi kartu **Perubahan pesanan Bu Rina** (Paket A 20 → 25), bukan pesanan baru. Setelah Setujui: tetap satu pesanan, isinya 25 (bukan 45). Pemilik bisa Tolak. Bila ada lebih dari satu pesanan aktif atas nama itu yang cocok, bot menanyakan yang mana.
- **U2** "Bu Rina pkt a tambah 5" atau memakai alias menu diterapkan (20 → 25). Pencocokan menu lewat nama dan alias.
- **U3** Perubahan yang tidak mengubah apa pun: tidak disimpan, bot berkata tidak ada yang berubah (bukan "Pesanan diubah").
- **U4** Kartu perubahan (WhatsApp dan Perlu dicek) menampilkan seluruh isi pesanan: nilai lama untuk kolom yang tidak berubah (berlabel tidak berubah), lama → baru untuk yang berubah. Tidak ada kolom kosong seolah belum diisi.
- **U5** "Batalkan pesanan Pak Zulkifli" padahal tidak ada pesanan aktif atas nama itu: langsung dijawab tidak ada, tanpa membuat kartu. Sama untuk ubah dan info bayar. Bila ada nama mirip, disebut sebagai saran.
- **U6** "desi tanggal 6 des, 10 box paket a, lunas, ambil sendiri" saat ada draf menunggu bernama lain dengan menu, jumlah, dan tanggal sama: **tidak** ada peringatan ganda (dua nama terisi dan berbeda). Kecocokan menu dan jumlah saja hanya berlaku bila salah satu nama kosong. Draf yang namanya ditandai tidak dipakai sebagai pembanding. Peringatan ganda tidak pernah muncul di baris "Belum jelas".
- **U7** Nama mirip tapi tidak sama (Rini vs Rina): disarankan "Maksudnya Bu Rina (Minggu, Paket A 20)?", tidak diterapkan otomatis.
- **U8** Pesanan dari foto atau suara: tanggal, jumlah, dan nominal diberi peringatan "dari foto/suara, cek ulang" di kartu dan Perlu dicek. Tidak memblokir Setujui.
- **U9** "Paket A 10 box harga 40rb, DP 300rb": harga 40.000 dipakai untuk pesanan itu (total Rp400.000, DP diterima), ditandai "harga beda dari daftar menu (Rp35.000)". Nota yang memuat harga satuan diperlakukan sama. Harga daftar menu tidak berubah.
- **U10** Koreksi bebas: setelah kartu pesanan baru (tanpa pertanyaan), dalam 30 menit "bukan 20, 25" atau "jamnya ganti 11" dari nomor yang sama memperbarui kartu itu. Pesan yang berisi pesanan lain (nama berbeda, atau pesanan lengkap baru) tetap menjadi kartu baru.
- **U11** Tidak pernah diam: stiker, lokasi, dokumen, video, atau jenis lain yang tidak didukung dibalas "Kirim teks, voice note, atau foto pesanan."

## Gelombang 1: baca semua (skenario penerimaan)

Setiap angka harus sama dengan halaman web untuk akun yang sama, karena memanggil fungsi `lib/layanan` yang sama.

- **B1** "besok masak apa saja?" → daftar masak per menu (seperti Hari ini).
- **B2** "jadwal Sabtu", "besok ada kiriman apa?" → jadwal tanggal itu dengan jam, nama, isi, status bayar.
- **B3** "uang masuk hari ini?" → jumlah pembayaran tercatat hari itu.
- **B4** "siapa yang belum bayar?" → daftar + **"Total belum dibayar: RpX dari N pesanan"** (semua hasil, bukan hanya yang ditampilkan).
- **B5** "tagihan Bu Rina" → ringkasan, lalu pesan kedua berisi teks tagihan siap diteruskan.
- **B6** "penjualan bulan ini?", "menu terlaris?", "pelanggan terbesar?" → angka sama dengan Penjualan.
- **B7** "Bu Rina sudah pesan berapa kali?", "alamat Bu Rina?" → data Pelanggan.
- **B8** "harga Paket A?", "menu apa saja?" → data Menu.
- **B9** "yang belum dicek apa saja?" → draf menunggu.
- **B10** "riwayat pesanan Bu Rina" → perubahan dari order_events.
- **B11** "minta excel" → tautan ke halaman dengan tombol Unduh Excel.

Aturan jawaban: maks 1.024 karakter, maks 5 baris detail + "dan N lainnya", selalu tautan masuk ke halaman terkait. Nama tidak ada → "Tidak ada ... atas nama X". Nama cocok lebih dari satu pelanggan → daftar pilihan. Pertanyaan di luar usaha tetap ditolak. Jalur web Tambah tetap menolak pertanyaan.

## Gelombang 2 (belum dikerjakan)

Teks tagihan sudah masuk B5. Sisanya: ubah pelanggan, ubah/tambah menu dan harga lewat kartu, pesanan di luar daftar menu, nama sama beda orang.
