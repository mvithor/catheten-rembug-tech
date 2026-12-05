import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { DrafSchema, jenisIsianUsaha, type IsianDataUsaha, type PerubahanDataUsaha } from "@/lib/kontrak";
import { ekstraksi } from "@/lib/periksa/contoh";
import { KartuKeputusan } from "./kartu-keputusan";

const id = "00000000-0000-4000-8000-000000000001";

it.each([
  [{ aksi: "alamat", nama: "Bu Rina", nilai: "Jl. Kenanga 5", bukti: "Jl. Kenanga 5" },
    { aksi: "alamat", nama: "Bu Rina", id, lama: "Jl. Mawar 5", baru: "Jl. Kenanga 5" },
    "Pelanggan Bu Rina", "Jl. Mawar 5", "Jl. Kenanga 5"],
  [{ aksi: "harga", nama: "Paket A", nilai: 37000, bukti: "37rb" },
    { aksi: "harga", nama: "Paket A", id, lama: 35000, baru: 37000, satuan: "box" },
    "Menu Paket A", "Rp35.000 per box", "Rp37.000 per box"],
] satisfies [IsianDataUsaha, PerubahanDataUsaha, string, string, string][])(
  "menampilkan nilai Lama dan Baru di kartu Perlu dicek untuk %j",
  (perubahan_usaha, perubahanUsaha, judul, lama, baru) => {
    const jenis = jenisIsianUsaha(perubahan_usaha);
    const draf = DrafSchema.parse({
      id, jenis, status: "menunggu", dibuatPada: "2026-12-05T03:00:00.000Z", sumber: "chat",
      teksAsli: null, mediaUrl: null, data: { ...ekstraksi({ intent: jenis, perubahan_usaha }), perubahanUsaha },
      pemeriksaan: [], pertanyaan: [], saran: {}, sasaran: null,
    });
    const html = renderToStaticMarkup(
      <KartuKeputusan draf={draf} menu={[]} judul="" deskripsi="" posisi="" selesai={() => {}} onUrungkan={() => {}} />,
    );
    expect(html).toContain(judul);
    expect(html).toMatch(/>Lama<.*>Baru</);
    expect(html).toContain(lama);
    expect(html).toContain(baru);
    expect(html).toContain(">Tolak<");
    expect(html).toContain("Setujui</button>");
    expect(html).not.toContain("Jadwal kirim");
    if (jenis === "ubah_menu") expect(html).toContain("Periksa kartu terbaru untuk menyetujui pesanan yang masih menunggu.");
  },
);
