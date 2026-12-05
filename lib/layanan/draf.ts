// Draf yang menunggu persetujuan pemilik (Spek 05).
import { Op, type Attributes } from "sequelize";
import type { Draft, InboxMessage, ModelDb } from "@/db/models";
import type { Draf, SumberPesanan } from "@/lib/kontrak";
import { kueriAkun } from "@/lib/db";
import { periksa } from "@/lib/periksa/periksa";
import { ambilPesananRingkas } from "./pesanan-ringkas";

type BarisDraf = Attributes<Draft> & { pesan?: Attributes<InboxMessage>[] };

function sumberDraf(pesan: Attributes<InboxMessage>[]): SumberPesanan {
  if (pesan.some(({ tipe }) => tipe === "suara")) return "suara";
  if (pesan.some(({ tipe }) => tipe === "foto")) return "foto";
  return pesan.some(({ sumber }) => sumber === "web") ? "web" : "chat";
}

// Saran jam tidak disimpan. Diturunkan lagi lewat pemeriksa agar aturannya satu.
function saranDraf(data: Draf["data"]): Draf["saran"] {
  return periksa({ ekstraksi: data, menu: [], pesananAktif: [], sekarang: new Date() }).saran;
}

export function hitungDrafMenunggu(accountId: string, model?: ModelDb): Promise<number> {
  return kueriAkun(accountId, model).draf.count({ where: { status: "menunggu" } });
}

/** Paling lama dulu. Jumlah kueri tidak bergantung jumlah draf. */
export async function daftarDraf(accountId: string, model?: ModelDb): Promise<Draf[]> {
  const draf = (await kueriAkun(accountId, model).draf.findAll({
    where: { status: "menunggu" },
    include: [{ association: "pesan", include: [] }], // lihat catatan di pesanan-ringkas.ts
    order: [["createdAt", "ASC"]],
  })).map((baris) => baris.get({ plain: true }) as BarisDraf);

  // `orderId` pada pesanan baru adalah hasil, bukan sasaran.
  const idSasaran = draf.flatMap(({ jenis, orderId }) => (jenis !== "pesanan_baru" && orderId ? [orderId] : []));
  const sasaran = idSasaran.length
    ? await ambilPesananRingkas(accountId, { id: { [Op.in]: idSasaran } }, model)
    : [];
  const petaSasaran = new Map(sasaran.map((baris) => [baris.id, baris]));

  return draf.map((baris) => {
    // Ketukan tombol bukan isi pesanan.
    const pesan = (baris.pesan ?? [])
      .filter(({ tipe }) => tipe !== "tombol")
      .sort((a, b) => a.diterimaPada.getTime() - b.diterimaPada.getTime());
    return {
      id: baris.id,
      jenis: baris.jenis,
      status: baris.status,
      dibuatPada: baris.createdAt.toISOString(),
      sumber: sumberDraf(pesan),
      teksAsli: pesan.flatMap(({ isi }) => (isi ? [isi] : [])).join("\n") || null,
      mediaUrl: pesan.find(({ mediaUrl }) => mediaUrl)?.mediaUrl ?? null,
      data: baris.data,
      pemeriksaan: baris.pemeriksaan,
      pertanyaan: baris.pertanyaan.slice(0, 3),
      saran: saranDraf(baris.data),
      sasaran: (baris.jenis !== "pesanan_baru" && baris.orderId && petaSasaran.get(baris.orderId)) || null,
    };
  });
}
