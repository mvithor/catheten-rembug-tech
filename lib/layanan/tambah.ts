import { randomUUID } from "node:crypto";
import type { BerkasAI } from "@/lib/ai";
import { kueriAkun } from "@/lib/db";
import { batasAiTercapai } from "@/lib/layanan/batas-ai";
import { buatDrafDariWeb } from "@/lib/proses/buat-draf";

type MasukanWeb = { tipe: "teks"; isi: string } | { tipe: "suara" | "foto"; isi: null; berkas: BerkasAI };

async function tambahDariWeb(accountId: string, masukan: MasukanWeb, sekarang: Date) {
  const kueri = kueriAkun(accountId);
  // Batas dicek sebelum pesan disimpan agar AI tidak dipanggil.
  if (await batasAiTercapai(kueri, sekarang)) return { status: "batas_pemakaian" } as const;
  // Penyapu hanya mengklaim pesan WhatsApp. Pesan web diproses langsung.
  // Berkas hanya diteruskan ke AI; tidak disimpan ke disk atau database.
  const baris = await kueri.pesanMasuk.create({
    eventId: `web:${randomUUID()}`,
    sumber: "web",
    tipe: masukan.tipe,
    isi: masukan.isi,
    waMessageId: null,
    mediaUrl: null,
    diterimaPada: sekarang,
    status: "diproses",
    percobaan: 1,
  });
  const pesan = baris.get({ plain: true });
  const where = { id: pesan.id };
  let hasil;
  try {
    hasil = await buatDrafDariWeb(kueri, pesan, masukan.tipe === "teks" ? undefined : masukan.berkas);
    if (!hasil) throw new Error("Pembuatan draf web tidak mengembalikan hasil.");
  } catch (galat) {
    await kueri.pesanMasuk.update({ status: "gagal", galat: "Pembuatan draf gagal." }, { where });
    throw galat;
  }
  if (hasil.status === "gagal_baca") {
    await kueri.pesanMasuk.update({ status: "gagal", galat: "Pesan belum berhasil dibaca." }, { where });
  }
  if (hasil.status === "bukan_pesanan" || hasil.status === "tanya_pesanan" || hasil.status === "tanpa_sasaran"
    || hasil.status === "banyak_pesanan") {
    await kueri.pesanMasuk.update({ status: "selesai" }, { where });
  }
  return hasil;
}

export function tambahDariTeks(accountId: string, teks: string, sekarang = new Date()) {
  return tambahDariWeb(accountId, { tipe: "teks", isi: teks }, sekarang);
}

/** Rekaman suara (audio/*) atau foto nota (image/*) dari web. */
export function tambahDariBerkas(accountId: string, berkas: BerkasAI, sekarang = new Date()) {
  const tipe = berkas.mimeType.toLowerCase().startsWith("audio/") ? "suara" : "foto";
  return tambahDariWeb(accountId, { tipe, isi: null, berkas }, sekarang);
}
