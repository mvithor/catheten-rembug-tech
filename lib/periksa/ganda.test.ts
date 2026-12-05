import { describe, expect, it } from "vitest";
import { teksKartu } from "@/lib/wa/teks";
import { ekstraksi, item, kirim, MENU, pesanan, SEKARANG } from "./contoh";
import { cariGanda } from "./ganda";
import { periksa } from "./periksa";

const baru = (nama: string | null, tanggal = "2026-12-11", jumlah = 25) => ekstraksi({
  pelanggan: { nama, bukti: nama },
  item: [item({ menu: "Snack Box", jumlah, bukti: "Snack Box" })],
  kirim: kirim({ tanggal, jam: "10:00", cara: "diambil", bukti: "11 Des jam 10" }),
  bayar: { status: "lunas", nominal: null, bukti: "lunas" },
});
const teks = "Bu Sari Snack Box 25, 11 Des jam 10 diambil, lunas";
const aktif = (nama: string, jumlah = 25) => pesanan("p1", nama, "2026-12-11", jumlah);

describe("peringatan pesanan ganda", () => {
  it("nama dan tanggal sama dengan pesanan aktif", () => {
    expect(cariGanda({ data: baru("Sari", "2026-12-11", 10), pesananAktif: [aktif("Sari")] }))
      .toBe("Mungkin ganda. Mirip pesanan Sari, Jumat, 11 Des, Snack Box 25 (disetujui).");
  });

  it("mencocokkan nama lain dan mengabaikan sapaan serta huruf besar", () => {
    expect(cariGanda({ data: baru("Bu Sari", "2026-12-11", 10), pesananAktif: [aktif("sari")] })).toContain("disetujui");
    expect(cariGanda({
      data: baru("Mbak Ayu", "2026-12-11", 10), pesananAktif: [{ ...aktif("Kantor Lurah"), namaLain: ["ayu"] }],
    })).toContain("Kantor Lurah");
  });

  it("menu dan jumlah hanya menggantikan nama yang kosong", () => {
    expect(cariGanda({ data: baru(null), pesananAktif: [aktif("Sari")] })).toContain("Sari");
    expect(cariGanda({ data: baru("Pak Budi"), pesananAktif: [aktif("Sari")] })).toBeNull();
    expect(cariGanda({ data: baru("Pak Budi", "2026-12-11", 24), pesananAktif: [aktif("Sari")] })).toBeNull();
  });

  it("kedua tanggal terisi dan berbeda bukan ganda", () => {
    expect(cariGanda({ data: baru("Sari", "2026-12-12"), pesananAktif: [aktif("Sari")] })).toBeNull();
  });

  it("tanggal sama dan nama cocok tetap ganda walau isi berbeda", () => {
    const drafMenunggu = [{ id: "d1", data: baru("Bu Sari", "2026-12-11", 40) }];
    expect(cariGanda({ data: baru("sari", "2026-12-11", 10), pesananAktif: [], drafMenunggu }))
      .toBe("Mungkin ganda. Mirip pesanan Bu Sari, Jumat, 11 Des, Snack Box 40 (menunggu dicek).");
  });

  describe("salah satu tanggal kosong", () => {
    const bayu = (tanggal: string | null, urutan: [string, number][], nama: string | null = "Pak Bayu") => ekstraksi({
      pelanggan: { nama, bukti: nama },
      item: urutan.map(([menu, jumlah]) => item({ menu, jumlah, bukti: menu })),
      kirim: kirim({ tanggal, bukti: tanggal ? "Senin 7 Des" : null }),
    });
    const isi: [string, number][] = [["Paket A", 20], ["Nasi Ayam Bakar", 50]];
    const foto = { id: "foto-1", data: bayu("2026-12-07", isi) };

    it("draf foto bertanggal vs draf web tanpa tanggal, isi sama, urutan beda: ganda", () => {
      expect(cariGanda({ data: bayu(null, [...isi].reverse()), pesananAktif: [], drafMenunggu: [foto] }))
        .toBe("Mungkin ganda. Mirip pesanan Pak Bayu, Senin, 7 Des, Paket A 20 + Nasi Ayam Bakar 50 (menunggu dicek).");
    });

    it("pembanding tanpa tanggal disebut 'tanggal belum disebut'", () => {
      const web = { id: "web-1", data: bayu(null, isi) };
      expect(cariGanda({ data: bayu("2026-12-07", isi, "bayu"), pesananAktif: [], drafMenunggu: [web] }))
        .toBe("Mungkin ganda. Mirip pesanan Pak Bayu, tanggal belum disebut, Paket A 20 + Nasi Ayam Bakar 50 (menunggu dicek).");
    });

    it("nama cocok tapi jumlah beda: bukan ganda", () => {
      expect(cariGanda({ data: bayu(null, [["Paket A", 20], ["Nasi Ayam Bakar", 45]]), pesananAktif: [], drafMenunggu: [foto] }))
        .toBeNull();
    });

    it("menu sama tapi nama beda: bukan ganda", () => {
      expect(cariGanda({ data: bayu(null, isi, "Bu Rini"), pesananAktif: [], drafMenunggu: [foto] })).toBeNull();
      expect(cariGanda({ data: bayu(null, isi, null), pesananAktif: [], drafMenunggu: [foto] })).toBeNull();
    });

    it("pesanan aktif juga dibandingkan dengan aturan yang sama", () => {
      expect(cariGanda({ data: baru("Sari", null as never), pesananAktif: [aktif("Sari")] })).toContain("(disetujui)");
      expect(cariGanda({ data: baru("Sari", null as never, 24), pesananAktif: [aktif("Sari")] })).toBeNull();
    });

    it("diri sendiri tidak dihitung", () => {
      expect(cariGanda({ data: bayu(null, isi), pesananAktif: [], drafMenunggu: [foto], drafId: "foto-1" })).toBeNull();
    });
  });

  it("draf menunggu lain ganda, diri sendiri dikecualikan, pesanan aktif didahulukan", () => {
    const drafMenunggu = [{ id: "d1", data: baru("Bu Sari") }];
    expect(cariGanda({ data: baru("sari"), pesananAktif: [], drafMenunggu }))
      .toBe("Mungkin ganda. Mirip pesanan Bu Sari, Jumat, 11 Des, Snack Box 25 (menunggu dicek).");
    expect(cariGanda({ data: baru("sari"), pesananAktif: [], drafMenunggu, drafId: "d1" })).toBeNull();
    expect(cariGanda({ data: baru("sari"), pesananAktif: [aktif("Sari")], drafMenunggu })).toContain("(disetujui)");
  });

  it("intent ubah tidak diperiksa", () => {
    expect(cariGanda({ data: { ...baru("Sari"), intent: "ubah" }, pesananAktif: [aktif("Sari")] })).toBeNull();
  });

  it("periksa menambah satu entri ganda tanpa pertanyaan, dan kartu menaruhnya di blok Cek dulu", () => {
    const hasil = periksa({
      ekstraksi: baru("Bu Sari"), teks, menu: MENU, pesananAktif: [{ ...aktif("Sari"), jamKirim: "10:00", cara: "diambil", statusBayar: "lunas" }], sekarang: SEKARANG,
    });
    expect(hasil.pemeriksaan.filter((p) => !p.lulus)).toEqual([
      { kolom: "ganda", lulus: false, pesan: "Mungkin ganda. Mirip pesanan Sari, Jumat, 11 Des, Snack Box 25 (disetujui)." },
    ]);
    expect(hasil.pertanyaan).toEqual([]);
    const kartu = teksKartu({ jenis: "pesanan_baru", data: hasil.data, pemeriksaan: hasil.pemeriksaan });
    const baris = kartu.split("\n");
    // Peringatan ganda menjadi butir pertama di blok "Cek dulu", dan kartu berakhir dengan saran menolak.
    expect(baris[0]).toBe("*PERLU DICEK · Pesanan baru*");
    expect(baris).toContain("• *Mungkin ganda*. Mirip pesanan Sari, Jumat, 11 Des, Snack Box 25 (disetujui).");
    expect(baris[baris.indexOf("*Cek dulu*") + 1]).toContain("*Mungkin ganda*");
    expect(kartu).not.toContain("Belum jelas");
    expect(baris.at(-1)).toBe("_Bila sama dengan pesanan lama, ketuk Tolak._");
  });

  it("baris ganda tetap utuh saat kartu dipotong", () => {
    const panjang = { ...baru("Bu Sari"), kirim: { ...baru("Bu Sari").kirim, alamat: "Jl. Uji ".repeat(200), cara: "diantar" as const } };
    const pesan = "Mungkin ganda. Mirip pesanan Sari, Jumat, 11 Des, Snack Box 25 (disetujui).";
    const kartu = teksKartu({ jenis: "pesanan_baru", data: panjang, pemeriksaan: [{ kolom: "ganda", lulus: false, pesan }] });
    expect(kartu.length).toBeLessThanOrEqual(1024);
    expect(kartu).toContain("*Cek dulu*\n• *Mungkin ganda*. Mirip pesanan Sari, Jumat, 11 Des, Snack Box 25 (disetujui).");
    expect(kartu.endsWith("_Bila sama dengan pesanan lama, ketuk Tolak._")).toBe(true);
  });
});
