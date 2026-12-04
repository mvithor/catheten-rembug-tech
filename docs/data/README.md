# Data kamus dan contoh pesan CATHETEN

Disiapkan 4 Desember 2026, sebelum sprint. Isinya data, bukan kode produk.

| Berkas | Isi |
|---|---|
| `Kamus_dan_Contoh_Pesan_CATHETEN_v2.xlsx` | Lembar isian tim setelah koreksi |
| `contoh-uji.jsonl` | 30 contoh untuk menguji ekstraksi. Tidak boleh masuk prompt |
| `contoh-prompt.jsonl` | 13 contoh yang boleh disisipkan ke prompt |
| `kamus.json` | 199 kata atau frasa unik |
| `menu.json` | Menu contoh untuk dua usaha. Harga karangan |

## Koreksi terhadap isian awal

- 66 sel tanggal terbalik hari dan bulan (tersimpan 12 April, maksudnya 4 Desember).
- Contoh 36: nominal DP 50.000 menjadi 500.000, sesuai isi pesan.
- Contoh 3: nama pelanggan dikosongkan karena tidak disebut di pesan.
- Contoh 30 sampai 32: jenis masukan menjadi foto, sesuai catatannya.
- Contoh 29: bahasa menjadi campuran.
- Duplikat kamus "minggu ngarep" digabung.

## Konvensi

- `intent`: `pesanan_baru`, `ubah`, `batal`, `info_bayar`, `bukan_pesanan`.
- Informasi yang tidak disebut bernilai `null` dan ditanyakan.
- Pesan ubah hanya memuat nilai baru yang disebut. Perubahan relatif ditulis sebagai `selisih`; program yang menghitung total.
- `bahasa` pada contoh mengikuti isian tim.

## Keterbatasan

- Semua contoh sintetis buatan tim. Bukan transaksi pelanggan nyata.
- Rekaman suara dan foto belum ada. Teksnya baru transkrip rencana.
- 32 entri kamus ditandai "dicek" tetapi catatannya masih meminta validasi penutur.
- Contoh prompt 101 sampai 105 (ubah, batal, info bayar, bukan pesanan) ditambahkan 5 Desember.
- Hasil uji dari data ini adalah uji internal.
