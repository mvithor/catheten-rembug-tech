---
type: keputusan
area: kompetisi
status: draf
created: 2026-12-05
updated: 2026-12-05
tags: [hackathon, cathetin, spek, api, autentikasi]
---

# CATHETEN Spek 05 API Web dan Masuk

Kontrak **K3** dan **K5**. Dibaca Backend dan Frontend. Frontend memakai bentuk ini untuk data tiruan sejak awal. Kembali ke [[CATHETEN Spek 00 Indeks]].

## Aturan

- Semua di bawah `/api/web`, JSON, camelCase, butuh sesi. `accountId` selalu dari sesi, tidak pernah dari klien.
- Tanggal `YYYY-MM-DD`, jam `HH:MM`, uang bilangan bulat.
- Galat: `{ "galat": "kode_singkat", "pesan": "Kalimat untuk pengguna" }` dengan status 400, 401, 404, 409, 500.
- Frontend memanggil data hanya lewat `lib/ui/data.ts`. Di sana mock diganti API.

## Bentuk bersama

```json
PesananRingkas = {
  "id": "uuid", "namaTampil": "Bu Rina", "tanggalKirim": "2026-12-06", "jamKirim": "10:00",
  "cara": "diantar", "alamat": "Jl. Melati 12", "status": "aktif", "sumber": "chat",
  "item": [{ "namaMenu": "Paket A", "jumlah": 20, "hargaSatuan": 35000 }],
  "totalBox": 20, "total": 700000, "dibayar": 500000, "sisa": 200000, "statusBayar": "dp"
}

Draf = {
  "id": "uuid", "jenis": "pesanan_baru", "status": "menunggu", "dibuatPada": "ISO",
  "sumber": "suara", "teksAsli": "...", "mediaUrl": null,
  "data": { "...": "bentuk K2" },
  "pemeriksaan": [{ "kolom": "kirim.jam", "lulus": false, "pesan": "Hanya disebut sore" }],
  "pertanyaan": ["Diantar ke mana?"],
  "saran": { "jamKirim": "15:00" },
  "sasaran": null
}
```
`sasaran` berisi `PesananRingkas` untuk ubah, batal, info bayar.

## Endpoint

| Metode dan jalur | Masukan | Keluaran |
|---|---|---|
| `GET hari-ini?tanggal=` | | `{ tanggal, pita:[{tanggal,totalBox,menunggu}], perluTindakan:[{jenis:"cek"\|"tagih"\|"besok",judul,keterangan,orderId?,draftId?}], jadwal:[PesananRingkas], daftarMasak:[{namaMenu,jumlah}], pembayaran:{nilai,masuk,belum}, perubahan:[{keterangan,waktu}] }` |
| `GET ringkas` | | `{ menunggu: 2 }` (disegarkan tiap 10 detik) |
| `GET draf` | | `{ draf:[Draf] }` |
| `PATCH draf/:id` | `{ namaPelanggan?, item?:[{menuItemId,jumlah}], tanggalKirim?, jamKirim?, cara?, alamat?, statusBayar?, nominal?, orderId? }` | `Draf` |
| `POST draf/:id/setujui` | | `{ orderId }` (409 bila syarat belum lengkap) |
| `POST draf/:id/tolak` | `{ alasan? }` | `{ ok:true }` |
| `GET pesanan?status=&cari=&dari=&sampai=&cara=&hal=1&per=10` | | `{ baris:[PesananRingkas], total, jumlahPerStatus:{semua,belumBayar,dp,lunas} }` |
| `GET pesanan/:id` | | `PesananRingkas` + `{ kutipan, riwayat:[{jenis,keterangan,waktu}], pembayaran:[{jumlah,cara,tanggal,catatan}], teksTagihan }` |
| `PATCH pesanan/:id` | kolom seperti draf + `alasan` | `PesananRingkas` |
| `POST pesanan/:id/pembayaran` | `{ jumlah, cara?, tanggal, catatan? }` | `PesananRingkas` |
| `GET penjualan?bulan=YYYY-MM` | | `{ penjualan, uangMasuk, belumDibayar, jumlahPesanan, jumlahBox, bulanLalu, grafik:[{bulan,nilai}], tagihanTerbesar:[...], menuTerlaris:[{namaMenu,jumlah,nilai}], pelangganTerbesar:[{nama,pesanan,nilai}] }` |
| `GET pelanggan?cari=` | | `{ baris:[{id,nama,alamat,telepon,pesanan,nilai,belumLunas}] }` |
| `PATCH pelanggan/:id` | `{ nama?, namaLain?, telepon?, alamat? }` | baris |
| `GET menu` / `POST menu` / `PATCH menu/:id` | `{ nama, harga, satuan, alias, isi?, aktif }` | `{ baris }` / baris |
| `POST tambah` | `{ teks }` | `{ draftId }` |
| `GET ekspor.xlsx?dari=&sampai=&isi=pesanan,masak,bayar` | | berkas xlsx |
| `GET pengaturan` / `PATCH pengaturan` | `{ namaUsaha, namaPemilik, kota }` | profil dan status sambungan |

Penjualan = total pesanan tidak batal pada bulan kirim. Uang masuk = jumlah pembayaran pesanan tersebut. Jangan memakai kata "untung" atau "laba".

## Masuk (K5)

| Jalur | Cara |
|---|---|
| Dari bot | `GET /masuk?t=<token>`. Token acak, disimpan hanya hash-nya, berlaku 30 menit |
| Akun demo (proyektor dan juri) | Halaman `/masuk` dengan isian kode. `POST /api/masuk/demo { kode }` dicocokkan dengan `DEMO_ACCESS_CODE` |
| Keluar | `POST /api/masuk/keluar` |

- Sesi: cookie `catheten_sesi` bertanda tangan HMAC (`SESSION_SECRET`), `httpOnly`, `secure`, `sameSite=lax`, 7 hari, berisi `accountId` dan waktu habis.
- Pelindung rute: `proxy.ts` bila Next.js 16 atau lebih baru, `middleware.ts` bila lebih lama. Tanpa sesi, halaman dialihkan ke `/masuk` dan API menjawab 401.
