import { describe, expect, it } from "vitest";
import { pilahPesan } from "./pemilah";

const sekarang = new Date("2026-12-06T04:00:00Z");
const terbaru = { id: "draf-terbaru", pertanyaan: [], dibuatPada: new Date(sekarang.getTime() - 60_000), jumlahMenunggu: 3 };
const rujuk = (status = "menunggu") => ({ drafKonteks: { id: "draf-dibalas", status } });

describe("balasan (geser) pada kartu tertentu", () => {
  it("teks biasa menjadi jawaban untuk kartu yang dibalas, bukan kartu terbaru", () => {
    expect(pilahPesan({ tipe: "teks", isi: "jamnya jadi jam 9", ...rujuk() }, terbaru, sekarang))
      .toEqual({ jenis: "jawaban_draf", draftId: "draf-dibalas" });
  });

  it.each([["ya", "setujui"], ["setujui", "setujui"], ["tolak", "tolak"]])(
    "%j yang membalas kartu memutus kartu itu walau beberapa kartu menunggu", (isi, aksi) => {
      expect(pilahPesan({ tipe: "teks", isi, ...rujuk() }, terbaru, sekarang))
        .toEqual({ jenis: "aksi_draf", aksi, draftId: "draf-dibalas" });
    });

  it("tanpa balasan, \"ya\" saat beberapa kartu menunggu tetap ambigu", () => {
    expect(pilahPesan({ tipe: "teks", isi: "ya" }, terbaru, sekarang)).toEqual({ jenis: "aksi_ambigu", jumlah: 3 });
  });

  it("kartu yang dibalas tetap dituju walau lebih tua dari 30 menit dan tanpa kartu terbaru", () => {
    expect(pilahPesan({ tipe: "suara", isi: null, ...rujuk() }, null, sekarang))
      .toEqual({ jenis: "jawaban_draf", draftId: "draf-dibalas" });
  });

  it.each(["disetujui", "ditolak"])("balasan pada kartu yang sudah %s tidak mengenai kartu lain yang menunggu", (status) => {
    // Koreksi diproses sebagai pesan baru (buat-draf menujukannya ke pesanan kartu itu bila disetujui).
    expect(pilahPesan({ tipe: "teks", isi: "jamnya jadi jam 9", ...rujuk(status) }, terbaru, sekarang))
      .toEqual({ jenis: "draf_baru" });
    // Kata aksi dijawab dengan keadaan kartu yang dibalas, bukan memutus kartu terbaru.
    expect(pilahPesan({ tipe: "teks", isi: "ya", ...rujuk(status) }, { ...terbaru, jumlahMenunggu: 1 }, sekarang))
      .toEqual({ jenis: "aksi_draf", aksi: "setujui", draftId: "draf-dibalas" });
  });
});
