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
      .toBe("Mungkin ganda. Sudah ada pesanan Sari, Jumat, 11 Des, Snack Box 25 (disetujui).");
  });

  it("mencocokkan nama lain dan mengabaikan sapaan serta huruf besar", () => {
    expect(cariGanda({ data: baru("Bu Sari", "2026-12-11", 10), pesananAktif: [aktif("sari")] })).toContain("disetujui");
    expect(cariGanda({
      data: baru("Mbak Ayu", "2026-12-11", 10), pesananAktif: [{ ...aktif("Kantor Lurah"), namaLain: ["ayu"] }],
    })).toContain("Kantor Lurah");
  });

  it("menu dan jumlah sama walau nama berbeda", () => {
    expect(cariGanda({ data: baru("Pak Budi"), pesananAktif: [aktif("Sari")] })).toContain("Sari");
    expect(cariGanda({ data: baru("Pak Budi", "2026-12-11", 24), pesananAktif: [aktif("Sari")] })).toBeNull();
  });

  it("tanggal berbeda bukan ganda", () => {
    expect(cariGanda({ data: baru("Sari", "2026-12-12"), pesananAktif: [aktif("Sari")] })).toBeNull();
    expect(cariGanda({ data: baru("Sari", null as never), pesananAktif: [aktif("Sari")] })).toBeNull();
  });

  it("draf menunggu lain ganda, diri sendiri dikecualikan, pesanan aktif didahulukan", () => {
    const drafMenunggu = [{ id: "d1", data: baru("Bu Sari") }];
    expect(cariGanda({ data: baru("sari"), pesananAktif: [], drafMenunggu }))
      .toBe("Mungkin ganda. Sudah ada pesanan Bu Sari, Jumat, 11 Des, Snack Box 25 (menunggu dicek).");
    expect(cariGanda({ data: baru("sari"), pesananAktif: [], drafMenunggu, drafId: "d1" })).toBeNull();
    expect(cariGanda({ data: baru("sari"), pesananAktif: [aktif("Sari")], drafMenunggu })).toContain("(disetujui)");
  });

  it("intent ubah tidak diperiksa", () => {
    expect(cariGanda({ data: { ...baru("Sari"), intent: "ubah" }, pesananAktif: [aktif("Sari")] })).toBeNull();
  });

  it("periksa menambah satu entri ganda tanpa pertanyaan, dan kartu menaruhnya paling atas", () => {
    const hasil = periksa({
      ekstraksi: baru("Bu Sari"), teks, menu: MENU, pesananAktif: [aktif("Sari")], sekarang: SEKARANG,
    });
    expect(hasil.pemeriksaan.filter((p) => !p.lulus)).toEqual([
      { kolom: "ganda", lulus: false, pesan: "Mungkin ganda. Sudah ada pesanan Sari, Jumat, 11 Des, Snack Box 25 (disetujui)." },
    ]);
    expect(hasil.pertanyaan).toEqual([]);
    const kartu = teksKartu({ jenis: "pesanan_baru", data: hasil.data, pemeriksaan: hasil.pemeriksaan });
    const baris = kartu.split("\n");
    expect(baris[0]).toBe("Mungkin ganda. Sudah ada pesanan Sari, Jumat, 11 Des, Snack Box 25 (disetujui).");
    expect(baris[1]).toBe("Pesanan baru");
    expect(kartu).not.toContain("Belum jelas");
    expect(baris.at(-1)).toBe("Periksa, lalu ketuk tombol.");
  });

  it("baris ganda tetap utuh saat kartu dipotong", () => {
    const panjang = { ...baru("Bu Sari"), kirim: { ...baru("Bu Sari").kirim, alamat: "Jl. Uji ".repeat(200), cara: "diantar" as const } };
    const pesan = "Mungkin ganda. Sudah ada pesanan Sari, Jumat, 11 Des, Snack Box 25 (disetujui).";
    const kartu = teksKartu({ jenis: "pesanan_baru", data: panjang, pemeriksaan: [{ kolom: "ganda", lulus: false, pesan }] });
    expect(kartu.length).toBeLessThanOrEqual(1024);
    expect(kartu.startsWith(`${pesan}\nPesanan baru`)).toBe(true);
  });
});
