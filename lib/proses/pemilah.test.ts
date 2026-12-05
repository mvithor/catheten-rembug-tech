import { describe, expect, it } from "vitest";
import { pilahPesan } from "./pemilah";

const sekarang = new Date("2026-12-05T04:00:00Z");
const draf = {
  id: "draf-aktif",
  pertanyaan: ["Jam berapa?"],
  dibuatPada: new Date(sekarang.getTime() - 30 * 60_000),
};

describe("pilahPesan", () => {
  it.each(["setujui", "ubah", "tolak"])("mendahulukan tombol %s dan mengambil ID dari tombol", (aksi) => {
    expect(pilahPesan({ tipe: "tombol", isi: `${aksi}:draf-tombol` }, draf, sekarang)).toEqual({
      jenis: "aksi_draf", aksi, draftId: "draf-tombol",
    });
  });

  it.each([
    ["  Hari Ini  ", "hari_ini"], ["WEB", "tautan_masuk"], ["rekap", "tautan_masuk"],
  ])("mengenali perintah teks tepat %j walau ada draf aktif", (isi, jenis) => {
    expect(pilahPesan({ tipe: "teks", isi }, draf, sekarang)).toEqual({ jenis });
  });

  it.each([["ya", "setujui"], ["setujui", "setujui"], ["tolak", "tolak"]])(
    "memakai %j sebagai cadangan hanya bila ada draf aktif",
    (isi, aksi) => {
      expect(pilahPesan({ tipe: "teks", isi }, draf, sekarang)).toEqual({
        jenis: "aksi_draf", aksi, draftId: draf.id,
      });
      expect(pilahPesan({ tipe: "teks", isi }, null, sekarang)).toEqual({ jenis: "draf_baru" });
    },
  );

  it.each([
    ["Setujui.", "setujui"], ["  SETUJU! ", "setujui"], ["Ya", "setujui"], ["Satujui", "setujui"], ["stujui", "setujui"],
    ["setujuii", "setujui"], ["Tolak.", "tolak"],
  ])("satu kata aksi %j dengan tanda baca atau salah ketik ringan menjadi aksi bila ada draf", (isi, aksi) => {
    expect(pilahPesan({ tipe: "teks", isi }, draf, sekarang)).toEqual({ jenis: "aksi_draf", aksi, draftId: draf.id });
    expect(pilahPesan({ tipe: "teks", isi }, null, sekarang)).toEqual({ jenis: "draf_baru" });
  });

  it.each(["setujui tapi jamnya 6", "ya, jam 5", "ya 2", "tolk", "ketujuh", "sejuta", "tolak:draf-aktif"])(
    "kalimat lebih panjang atau kata lain %j tetap jawaban draf",
    (isi) => {
      expect(pilahPesan({ tipe: "teks", isi }, draf, sekarang)).toEqual({ jenis: "jawaban_draf", draftId: draf.id });
    },
  );

  it("suara selalu masuk jalur draf karena transkripnya baru ada setelah AI", () => {
    expect(pilahPesan({ tipe: "suara", isi: null }, draf, sekarang)).toEqual({ jenis: "jawaban_draf", draftId: draf.id });
  });

  it("mengirim konteks draf selama maksimal 30 menit termasuk kartu tanpa pertanyaan", () => {
    const pesan = { tipe: "teks", isi: "hari ini jam 10" } as const;
    expect(pilahPesan(pesan, draf, sekarang)).toEqual({ jenis: "jawaban_draf", draftId: draf.id });
    expect(pilahPesan(pesan, { ...draf, pertanyaan: [] }, sekarang)).toEqual({ jenis: "jawaban_draf", draftId: draf.id });
    expect(pilahPesan(pesan, draf, new Date(sekarang.getTime() + 1))).toEqual({ jenis: "draf_baru" });
  });

  it("balasan jam untuk draf yang hanya menyebut bagian hari dikenali sebagai jawaban draf", () => {
    const drafSore = { id: "draf-sore", pertanyaan: ["Sore jam berapa?"], dibuatPada: new Date(sekarang.getTime() - 5 * 60_000) };
    expect(pilahPesan({ tipe: "teks", isi: "jam 4" }, drafSore, sekarang)).toEqual({ jenis: "jawaban_draf", draftId: "draf-sore" });
  });

  it("memperlakukan keterangan media dan teks mirip ID tombol sebagai bahan draf", () => {
    expect(pilahPesan({ tipe: "foto", isi: "web" }, null, sekarang)).toEqual({ jenis: "draf_baru" });
    expect(pilahPesan({ tipe: "teks", isi: "tolak:draf-aktif" }, null, sekarang)).toEqual({ jenis: "draf_baru" });
    expect(pilahPesan({ tipe: "tombol", isi: "tolak:" }, null, sekarang)).toEqual({ jenis: "jenis_tidak_didukung" });
  });

  it("jawaban pelanggan yang diteruskan pemilik masuk sebagai jawaban draf yang menanyakan alamat", () => {
    const drafAlamat = { id: "draf-alamat", pertanyaan: ["Diantar ke alamat mana?"], dibuatPada: new Date(sekarang.getTime() - 5 * 60_000) };
    expect(pilahPesan({ tipe: "teks", isi: "Alamatnya Jl. Contoh 12 ya" }, drafAlamat, sekarang))
      .toEqual({ jenis: "jawaban_draf", draftId: "draf-alamat" });
  });
});
