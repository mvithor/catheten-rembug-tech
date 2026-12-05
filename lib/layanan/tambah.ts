import { randomUUID } from "node:crypto";
import { kueriAkun } from "@/lib/db";
import { buatDrafDariWeb } from "@/lib/proses/buat-draf";

export async function tambahDariTeks(accountId: string, teks: string, sekarang = new Date()) {
  const kueri = kueriAkun(accountId);
  // Penyapu hanya mengklaim pesan WhatsApp. Pesan web diproses langsung.
  const baris = await kueri.pesanMasuk.create({
    eventId: `web:${randomUUID()}`,
    sumber: "web",
    tipe: "teks",
    isi: teks,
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
    hasil = await buatDrafDariWeb(kueri, pesan);
    if (!hasil) throw new Error("Pembuatan draf web tidak mengembalikan hasil.");
  } catch (galat) {
    await kueri.pesanMasuk.update({ status: "gagal", galat: "Pembuatan draf gagal." }, { where });
    throw galat;
  }
  if (hasil.status === "gagal_baca") {
    await kueri.pesanMasuk.update({ status: "gagal", galat: "Pesan belum berhasil dibaca." }, { where });
  }
  if (hasil.status === "bukan_pesanan") {
    await kueri.pesanMasuk.update({ status: "selesai" }, { where });
  }
  return hasil;
}
