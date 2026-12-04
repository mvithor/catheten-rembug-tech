---
type: keputusan
area: kompetisi
status: draf
created: 2026-12-05
updated: 2026-12-05
tags: [hackathon, cathetin, spek, database, sequelize, relasi]
---

# CATHETEN Spek 02 Data dan Relasi

Kontrak **K1**. Dibaca Backend, DevOps, dan Frontend. Diubah hanya oleh Koordinator Utama. Kembali ke [[CATHETEN Spek 00 Indeks]].

## Aturan umum

- Postgres 17 (Supabase, session pooler, SSL wajib), Sequelize 6, migrasi sequelize-cli. **Dilarang `sync()`**.
- Nama tabel jamak snake_case, kolom snake_case (`underscored: true`). Semua tabel punya `created_at` dan `updated_at` (`timestamptz`).
- Kunci utama `id` UUID (`gen_random_uuid()`).
- Uang berupa bilangan bulat rupiah. Tanggal kirim `date`, jam `time`, waktu kejadian `timestamptz`. Tampilan WIB (`Asia/Jakarta`).
- Setiap tabel selain `accounts` punya `account_id` wajib. Semua kueri lewat satu pembantu yang menyertakan `account_id`.
- Setiap migrasi menyalakan RLS tanpa kebijakan pada tabel barunya, termasuk `SequelizeMeta`.
- Pengaturan Next.js: `sequelize`, `pg`, `pg-hstore` di `serverExternalPackages`; satu instance di `globalThis`; rute memakai runtime Node.

## Diagram relasi

```mermaid
erDiagram
  accounts ||--o{ menu_items : punya
  accounts ||--o{ customers : punya
  accounts ||--o{ inbox_messages : menerima
  accounts ||--o{ drafts : memeriksa
  accounts ||--o{ orders : mencatat
  accounts ||--o{ login_tokens : masuk
  accounts ||--o{ ai_calls : memakai
  customers ||--o{ orders : memesan
  drafts ||--o{ inbox_messages : berasal
  orders ||--o{ order_items : berisi
  orders ||--o{ order_events : riwayat
  orders ||--o{ payments : dibayar
  orders ||--o{ drafts : sasaran
  menu_items ||--o{ order_items : dirujuk
  drafts ||--o{ order_events : memicu
  drafts ||--o{ payments : memicu
```

## Tabel

### accounts
| Kolom | Tipe | Aturan |
|---|---|---|
| id | uuid | PK |
| nama_usaha, nama_pemilik | varchar | wajib |
| nomor_wa | varchar(20) | unik, hanya angka dengan awalan 62. Ini daftar nomor terdaftar |
| kota | varchar | boleh kosong |
| demo | boolean | default false. Akun yang boleh dimasuki lewat kode demo |

### menu_items
| Kolom | Tipe | Aturan |
|---|---|---|
| nama | varchar | unik per akun (tanpa beda huruf besar) |
| alias | jsonb | larik string, sebutan pelanggan |
| harga | integer | rupiah |
| satuan | varchar | box, porsi, dus |
| isi | text | boleh kosong |
| aktif | boolean | default true ("Bisa dipesan") |

### customers
| Kolom | Tipe | Aturan |
|---|---|---|
| nama | varchar | wajib, indeks (account_id, nama) |
| nama_lain | jsonb | larik string |
| telepon, alamat | varchar, text | boleh kosong |

### inbox_messages
| Kolom | Tipe | Aturan |
|---|---|---|
| event_id | varchar | **unik** (header `X-Kirim-Event-Id`; untuk web `web:<uuid>`) |
| wa_message_id | varchar | wamid, boleh kosong |
| sumber | enum | `whatsapp`, `web` |
| tipe | enum | `teks`, `suara`, `foto`, `tombol` |
| isi | text | teks pesan |
| transkrip | text | hasil baca suara atau foto |
| media_url | text | boleh kosong |
| status | enum | `baru`, `diproses`, `selesai`, `gagal` |
| percobaan | integer | default 0, maksimal 3 |
| galat | text | tanpa isi pesan |
| diterima_pada | timestamptz | dari `timestamp` pesan |
| draft_id | uuid | FK drafts, boleh kosong |

Indeks (status, diterima_pada) untuk penyapu.

### drafts
| Kolom | Tipe | Aturan |
|---|---|---|
| jenis | enum | `pesanan_baru`, `ubah`, `batal`, `info_bayar` |
| status | enum | `menunggu`, `disetujui`, `ditolak`, `digantikan` |
| data | jsonb | bentuk K2 setelah normalisasi |
| pemeriksaan | jsonb | larik `{kolom, lulus, pesan}` |
| pertanyaan | jsonb | larik string |
| order_id | uuid | FK orders. Sasaran untuk ubah, batal, info bayar. Hasil untuk pesanan baru setelah disetujui |
| kartu_wa_id | varchar | wamid kartu terakhir |
| disetujui_pada, ditolak_pada | timestamptz | |
| alasan_tolak | varchar | |

### orders
| Kolom | Tipe | Aturan |
|---|---|---|
| customer_id | uuid | FK customers, boleh kosong |
| nama_tampil | varchar | nama saat dicatat, boleh "Tanpa nama" |
| tanggal_kirim | date | **wajib** |
| jam_kirim | time | boleh kosong |
| cara | enum | `diantar`, `diambil`, boleh kosong |
| alamat | text | |
| status | enum | `aktif`, `selesai`, `batal` |
| total | integer | dihitung program dari item |
| sumber | enum | `chat`, `suara`, `foto`, `web` |
| kutipan | jsonb | pesan asli dan potongan bukti |
| catatan | text | |

Indeks (account_id, tanggal_kirim, status). **Status bayar tidak disimpan**: `lunas` bila jumlah pembayaran >= total, `dp` bila > 0, selain itu `belum_bayar`. Selalu dihitung dengan satu kueri agregat, bukan per baris.

### order_items
| Kolom | Tipe | Aturan |
|---|---|---|
| order_id | uuid | FK, hapus berantai |
| menu_item_id | uuid | FK, boleh kosong |
| nama_menu | varchar | salinan saat dicatat |
| jumlah | integer | > 0 |
| harga_satuan | integer | salinan saat dicatat |

### order_events
| Kolom | Tipe | Aturan |
|---|---|---|
| order_id | uuid | FK |
| draft_id | uuid | FK, boleh kosong |
| jenis | enum | `dibuat`, `ubah`, `bayar`, `batal` |
| keterangan | varchar | kalimat singkat untuk riwayat |
| sebelum, sesudah | jsonb | hanya kolom yang berubah |

### payments
| Kolom | Tipe | Aturan |
|---|---|---|
| order_id | uuid | FK |
| jumlah | integer | > 0 |
| cara | enum | `tunai`, `transfer`, `qris`, boleh kosong |
| tanggal | date | |
| catatan | varchar | |
| draft_id | uuid | FK, boleh kosong |

### login_tokens
| Kolom | Tipe | Aturan |
|---|---|---|
| token_hash | varchar | unik, SHA-256 dari token |
| berlaku_sampai | timestamptz | 30 menit |

### ai_calls
| Kolom | Tipe | Aturan |
|---|---|---|
| account_id | uuid | boleh kosong untuk uji |
| draft_id | uuid | boleh kosong |
| model, tujuan | varchar | tujuan: `ekstraksi`, `uji` |
| latensi_ms, token_masuk, token_keluar | integer | |
| berhasil | boolean | |
| galat | varchar | tanpa isi pesan |

## Asosiasi Sequelize

| Dari | Asosiasi | Ke | Alias |
|---|---|---|---|
| Account | hasMany | MenuItem, Customer, InboxMessage, Draft, Order, LoginToken, AiCall | `menu`, `pelanggan`, `pesanMasuk`, `draf`, `pesanan`, `token`, `panggilanAi` |
| Customer | hasMany | Order | `pesanan` (Order belongsTo Customer `pelanggan`) |
| Order | hasMany | OrderItem, OrderEvent, Payment | `item`, `riwayat`, `pembayaran` |
| OrderItem | belongsTo | MenuItem | `menu` |
| Draft | hasMany | InboxMessage | `pesan` |
| Draft | belongsTo | Order | `pesanan` |
| OrderEvent, Payment | belongsTo | Draft | `draf` |

## Transaksi "Setujui" (satu transaksi database)

1. Kunci baris draf (`FOR UPDATE`). Bila status bukan `menunggu`, kembalikan hasil yang sudah ada (ketukan dua kali tidak membuat pesanan ganda).
2. `pesanan_baru`: cari pelanggan dengan `nama` atau `nama_lain` yang sama (tanpa beda huruf besar), buat bila tidak ada. Buat `orders` dan `order_items`, hitung `total`. Bila bayar `dp` dengan nominal, atau `lunas`, buat `payments`.
3. `ubah`: terapkan nilai baru. `selisih` dijumlahkan program ke item lama. Jumlah hasil <= 0 menghapus item.
4. `batal`: status pesanan `batal`.
5. `info_bayar`: buat `payments`.
6. Tulis `order_events`, tandai draf `disetujui`.

Syarat boleh disetujui: pesanan baru punya minimal satu item berjumlah dan `tanggal_kirim`; ubah, batal, info bayar punya `order_id`.

## Mencari pesanan sasaran (ubah, batal, info bayar)

Program, bukan AI: pesanan `aktif` milik akun dengan `tanggal_kirim` >= hari ini dan nama pelanggan cocok, disaring tanggal lama bila disebut. Tepat satu: isi `order_id`. Nol atau lebih dari satu: tanyakan "Pesanan yang mana?".
