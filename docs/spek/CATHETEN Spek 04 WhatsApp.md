---
type: keputusan
area: kompetisi
status: draf
created: 2026-12-05
updated: 2026-12-05
tags: [hackathon, cathetin, spek, whatsapp, kirimdev, webhook]
---

# CATHETEN Spek 04 WhatsApp

Kontrak **K4**. Dibaca Backend dan DevOps. Sumber: `docs.kirimdev.com` (webhooks overview, signing, payloads, send reply buttons), dibaca 5 Des. Belum diuji dengan pesan sungguhan. Kembali ke [[CATHETEN Spek 00 Indeks]].

## Webhook masuk

- Alamat: `POST /api/webhooks/kirimdev`. Event langganan: `message.received`. Filter `phone_number_ids`: nomor CATHETEN saja.
- *Secret* (`initial_secret`) tampil sekali saat langganan dibuat. Disimpan di `KIRIMDEV_WEBHOOK_SECRET`.
- Header: `X-Kirim-Source: meta`, `X-Kirim-Event`, `X-Kirim-Event-Id`, `X-Kirim-Signature: t=<detik>,v1=<hex>[,v1=<hex>]`.
- Tanda tangan: HMAC-SHA256 heksa dari `"{t}.{body mentah}"`. Tolak bila selisih `t` lebih dari 300 detik. Bandingkan waktu-konstan, lolos bila salah satu `v1` cocok. Baca body mentah **sebelum** parse JSON.
- Batas jawab 10 detik. Diulang sampai 8 kali. Dinonaktifkan setelah gagal berturut-turut.

## Bentuk isi (format Meta)

`entry[0].changes[0].value` berisi `metadata.phone_number_id` dan `messages[]`.

| `messages[0].type` | Isi yang diambil |
|---|---|
| `text` | `text.body` |
| `audio`, `image` | `{type}.id`, `mime_type`, `caption`; URL di `kirim.media_url` |
| `interactive` | `interactive.button_reply.id` |
| lainnya | diabaikan |

`messages[0].from` = nomor pengirim (angka, awalan 62). `messages[0].timestamp` = detik epoch. Pesan terusan ditandai `context.forwarded` (format Meta, perlu diverifikasi saat uji).

## Urutan penanganan di webhook

1. Verifikasi tanda tangan. Gagal: 401.
2. Event selain `message.received`: 200, selesai.
3. `from` tidak ada di `accounts.nomor_wa`: **200, tidak disimpan, tidak dicatat isinya, tidak dibalas.**
4. Simpan ke `inbox_messages` (`event_id` unik). Ganda: 200, selesai.
5. Kirim tanda dibaca dan indikator mengetik (tanpa menunggu).
6. Balas 200.

## Penyapu

Berjalan di proses server lewat `instrumentation.ts`, hanya bila `SWEEPER_ENABLED=on` (hanya di VPS, supaya laptop pengembang tidak ikut memproses). Cek tiap 5 detik, memproses pesan satu akun bila pesan terakhirnya sudah lebih tua dari 8 detik. Satu kelompok = satu pesanan.

## Pemilah, urut

| # | Kondisi | Tindakan (tanpa AI kecuali disebut) |
|---|---|---|
| 1 | Tombol `setujui:<draftId>`, `ubah:<draftId>`, `tolak:<draftId>` | Jalankan |
| 2 | Teks tepat "hari ini" | Balas jadwal hari ini |
| 3 | Teks tepat "web" atau "rekap" | Balas tautan masuk |
| 4 | Teks tepat "ya"/"setujui" atau "tolak" dan ada draf aktif | Cadangan bila tombol tidak tampil |
| 5 | Ada draf aktif dengan pertanyaan (dibuat <= 30 menit) | Gemini dengan konteks draf. `menjawab_draf` true: gabungkan, kirim kartu baru |
| 6 | Selain itu | Gemini, buat draf baru |

## Mengirim pesan

`POST https://api.kirimdev.com/v1/{PHONE_ID}/messages`, `Authorization: Bearer`, header `Idempotency-Key`. `PHONE_ID` dari `GET /v1/accounts`.

Kartu bertombol:

```json
{
  "messaging_product": "whatsapp", "to": "+62...", "type": "interactive",
  "interactive": {
    "type": "reply_buttons",
    "body": { "text": "..." },
    "action": { "buttons": [
      { "type": "reply", "reply": { "id": "setujui:<id>", "title": "Setujui" } },
      { "type": "reply", "reply": { "id": "ubah:<id>", "title": "Ubah" } },
      { "type": "reply", "reply": { "id": "tolak:<id>", "title": "Tolak" } }
    ] }
  }
}
```

Batas: isi 1024 karakter, judul tombol 20 karakter, maksimal 3 tombol. Bila kirim tombol gagal, kirim teks dengan baris "Balas: ya atau tolak".

Tanda dibaca: `{"messaging_product":"whatsapp","status":"read","message_id":"<wamid>","typing_indicator":{"type":"text"}}`.

Media: pakai `kirim.media_url`; cadangan `GET /v1/{PHONE_ID}/messages/{wamid}/media` (alihan).

## Teks bot

**Kartu**
```
Pesanan baru
Atas nama: Mbak Ayu
Snack Box x 25
Kirim: Selasa, 8 Des, jam ? (sore)
Bayar: belum disebut
Belum jelas: jam kirim, alamat.
Balas dengan jawabannya, atau ketuk tombol.
```
Judul mengikuti jenis: "Pesanan baru", "Ubah pesanan" (tulis lama lalu baru), "Batalkan pesanan", "Pembayaran".

**Tersimpan**
```
Tersimpan.
Selasa, 8 Des: 1 pesanan, 25 box.
Teks untuk pelanggan: "Baik Mbak Ayu, pesanan Snack Box 25 box untuk Selasa 8 Des sudah kami catat."
Lihat jadwal: <tautan>
```

**Hari ini**
```
Minggu, 6 Des: 3 pesanan, 65 box
10.00 Bu Rina, Paket A 20, sisa Rp200.000
11.30 Pak Darto, Nasi Ayam Bakar 30, lunas
15.00 Mbak Dewi, Snack Box 15, belum bayar Rp180.000
```
Kosong: "Hari ini belum ada kiriman."

**Lainnya**
- Tolak: "Draf dibuang. Tidak ada yang disimpan."
- Ubah: "Buka tautan ini untuk membetulkan: <tautan>"
- Bukan pesanan: "Ini sepertinya bukan pesanan, jadi tidak saya catat."
- Gagal baca: "Maaf, pesan belum berhasil dibaca. Coba kirim ulang."

Balasan dijaga hemat: satu kartu per kelompok pesan, satu konfirmasi per persetujuan.
