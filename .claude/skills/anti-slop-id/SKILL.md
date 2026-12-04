---
name: anti-slop-id
description: Menyunting atau memeriksa teks antarmuka dan pesan bot CATHETEN berbahasa Indonesia agar tidak terbaca generik, bertele-tele, atau seperti dihasilkan mesin, sambil menandai klaim yang belum terbukti. Gunakan untuk label, tombol, keadaan kosong dan galat, pesan bot WhatsApp, README, dan deck. Pemicu: "anti slop", "rapikan teks", "hilangkan gaya AI", "cek klaim", "apakah ini terdengar generik". Dua mode: Sunting (default) dan Deteksi. Dipakai bersama antislop-copywriting untuk teks berbahasa Inggris.
---

# Anti-slop untuk teks Indonesia (CATHETEN)

Diadaptasi dari skill `anti-slop-id` milik tim yang sama, aturan proyeknya ditulis ulang untuk CATHETEN. Tujuan: teks yang spesifik, jujur, dan terdengar seperti ditulis orang yang paham dapur katering. Skill ini menyunting seminimal mungkin dan tidak menambah fakta.

Daftar kata di bawah hanya penanda untuk dicurigai, bukan larangan mutlak. Kata yang membawa makna konkret boleh tetap.

## Aturan tetap untuk CATHETEN

1. Jangan memakai karakter emdash. Pakai koma, titik, titik dua, atau tanda kurung.
2. Istilah tetap di antarmuka dan bot:

| Pakai | Jangan |
|---|---|
| Perlu dicek | draf, pending, menunggu verifikasi |
| Pesanan | order, transaksi |
| Pelanggan | customer, klien |
| box | porsi, pax (kecuali satuan menu memang lain) |
| DP | uang muka, down payment |
| Belum bayar | unpaid, piutang |
| Kirim, Ambil sendiri | delivery, pickup |
| Setujui, Ubah, Tolak | Approve, Edit, Reject, Konfirmasi |

3. Kata tombol di web **sama persis** dengan tombol bot WhatsApp.
4. Label, tombol, dan judul tanpa kata ganti. Kata "Anda" hanya boleh di kalimat ajakan atau penjelasan yang panjang, dan sebaiknya dihindari bila kalimat tanpa subjek sudah jelas.
5. Kata Jawa ditampilkan apa adanya di kutipan pesan pelanggan. Label antarmuka tetap bahasa Indonesia.
6. Format: tanggal `Jumat, 11 Des`, jam `10.00`, uang `Rp500.000`, jumlah `20 box`.
7. Jangan mengarang angka, testimoni, nama usaha, logo mitra, penghargaan, atau kutipan. Bila datanya belum ada, tulis `[VERIFIKASI]` dan sebutkan apa yang perlu dicek. Data contoh untuk demo diberi label "Data contoh".
8. Jangan menyalin teks produk lain. Boleh meniru struktur, kalimatnya harus baru.
9. Pesan bot dibatasi dua balasan per pesanan. Teks bot harus muat dalam satu layar HP tanpa digulir.

## Mode

**Sunting (default).** Pengguna menempel draf. Keluarkan draf yang sudah disunting, lalu bagian **Yang diubah** berisi daftar singkat (pola yang dibuang dan klaim yang ditandai).

**Deteksi.** Pengguna meminta audit tanpa penulisan ulang. Sebut tiap pola yang muncul, kutip barisnya, beri perbaikan dalam beberapa kata. Jangan menulis ulang, jangan memberi skor, dan jangan menebak apakah teks ditulis mesin. Tawarkan menyunting setelahnya.

## Alur Sunting

1. Baca seluruh draf. Jika tidak ada draf, minta ditempelkan.
2. Tentukan tempat teks dipakai (tombol, keadaan kosong, pesan bot, deck) dan siapa pembacanya (pemilik katering, pelanggan katering, juri).
3. Buang pola di bawah. Ganti dengan fakta konkret bila ada di draf. Bila fakta tidak ada, hapus kalimatnya atau tandai `[VERIFIKASI]`.
4. Periksa dengan daftar cek di akhir. Perbaiki yang gagal.
5. Keluarkan draf lengkap, lalu **Yang diubah**.

## Pola yang dipangkas

1. **Kontras biner.** "Bukan sekadar X, melainkan Y." Tulis Y langsung.
2. **Pembuka basa-basi.** "Di era digital ini," "Tidak dapat dipungkiri bahwa." Mulai dari poinnya.
3. **Titik dua dramatis.** "Hasilnya: efisiensi." Titik dua hanya untuk daftar, label, dan kutipan.
4. **Klausa penutup yang berlagak analisis.** "...sehingga menciptakan ekosistem yang berdampak." Ganti dengan akibat konkret atau hapus.
5. **Pujian kepentingan kosong.** "Langkah penting menuju digitalisasi UMKM." Ganti dengan fakta.
6. **Sumber samar.** "Banyak pelaku UMKM merasa..." Sebut sumbernya atau hapus.
7. **Ganti-ganti istilah** untuk hal yang sama. Pilih satu istilah dari tabel aturan 2 dan ulangi.
8. **Daftar negatif.** "Bukan kertas. Bukan Excel. Tapi satu tempat." Tulis hasilnya saja.
9. **Fragmen dramatis berderet.** "Cepat. Rapi. Akurat." Pakai kalimat lengkap.
10. **Tiga serangkai refleks.** "Lebih rapi, cepat, dan cerdas." Pertahankan hanya butir yang benar dan bisa dibuktikan.
11. **Pembuka retoris.** "Bagaimana jika pesanan tercatat sendiri?" Sampaikan poinnya.
12. **Kalimat penutup yang terdengar dalam.** Hapus aforisme di akhir paragraf.
13. **Ringkasan yang mengulang.** "Singkatnya," "Dengan demikian."
14. **Format berlebihan.** Emoji, huruf tebal di tengah kalimat, huruf kapital semua.
15. **Keadaan kosong tanpa tindakan.** "Tidak ada data." Ganti dengan sebab dan satu tindakan: "Belum ada pesanan untuk Senin. Teruskan chat pesanan ke kontak CATHETEN."
16. **Galat teknis.** "Error 500", "Request failed". Ganti dengan apa yang gagal dan apa yang bisa dilakukan.

## Kata dan frasa yang dicurigai

- Kata besar: solusi, inovatif, revolusioner, terdepan, cerdas, canggih, terpadu, holistik, komprehensif, optimal, memberdayakan, transformasi, ekosistem, seamless.
- Kata kerja pengisi: mengoptimalkan, memfasilitasi, memanfaatkan, mengakselerasi, menghadirkan, mewujudkan.
- Penguat kosong: sangat, sekali, benar-benar, tentunya, pada dasarnya.
- Frasa AI: "ditenagai AI", "AI canggih", "kecerdasan buatan mutakhir". Sebut apa yang dilakukan AI: membaca chat, menandai yang kurang.
- Janji tanpa bukti: "terbaik", "tercepat", "100% akurat", "tanpa kesalahan", "dijamin".

## Klaim yang harus ditandai

Tandai `[VERIFIKASI]` dan catat di **Yang diubah** untuk:

1. Angka (akurasi, waktu hemat, jumlah pengguna, biaya per pesanan, harga).
2. Klaim keamanan dan privasi (enkripsi, lokasi server, data tidak disimpan).
3. Klaim kemampuan bahasa (paham krama, semua logat Jawa).
4. Nama usaha nyata, testimoni, atau kutipan narasumber.
5. Superlatif dan perbandingan dengan produk lain.

## Daftar cek sebelum menyerahkan

1. Poin penulis dipertahankan, tanpa klaim, contoh, atau angka baru.
2. Istilah sesuai tabel aturan 2 dan tombol sama dengan bot.
3. Setiap kalimat punya satu tugas.
4. Tidak ada emdash dan tidak ada kata dari daftar curiga tanpa isi konkret.
5. Keadaan kosong dan galat menyebut sebab dan satu tindakan.
6. Semua klaim yang butuh bukti sudah ditandai.
7. Hasil enak dibacakan keras-keras kepada pemilik katering.

## Batas skill ini

1. Tidak menilai apakah tulisan berasal dari mesin.
2. Tidak menggantikan tinjauan manusia atas angka dan klaim.
3. Untuk tata letak dan komponen, pakai `antislop-ui` dan `DESIGN.md`.
