import { describe, expect, it } from "vitest";
import type { PesananRingkas } from "@/lib/kontrak";
import contoh from "@/mock/pesanan.json";
import detail from "@/mock/pesanan-detail.json";
import { gantiCara, kelompokPerTanggal, labelRentang, potongKutipan } from "./logika";

describe("logika layar pesanan", () => {
  it("menulis rentang tanggal", () => {
    expect(labelRentang()).toBe("Semua tanggal");
    expect(labelRentang("2026-12-01", "2026-12-14")).toBe("1 sampai 14 Des");
    expect(labelRentang("2026-11-30", "2026-12-02")).toBe("30 Nov sampai 2 Des");
    expect(labelRentang("2026-12-06", "2026-12-06")).toBe("6 Des");
  });

  it("menjaga paling sedikit satu cara tercentang", () => {
    expect(gantiCara(undefined, "diantar")).toBe("diambil");
    expect(gantiCara("diambil", "diantar")).toBeUndefined();
    expect(gantiCara("diambil", "diambil")).toBeUndefined();
  });

  it("mengelompokkan per tanggal dengan jumlah box", () => {
    const kelompok = kelompokPerTanggal(contoh.baris as PesananRingkas[]);
    expect(kelompok.map((k) => [k.tanggal, k.totalBox])).toEqual([
      ["2026-12-05", 25],
      ["2026-12-06", 65],
      ["2026-12-07", 85],
      ["2026-12-09", 15],
    ]);
  });

  it("tidak menghitung box pesanan batal, tetapi tetap menampilkan barisnya", () => {
    const [pertama, kedua] = (contoh.baris as PesananRingkas[]).filter((baris) => baris.tanggalKirim === "2026-12-06");
    const [kelompok] = kelompokPerTanggal([pertama, { ...kedua, status: "batal" }]);
    expect(kelompok.baris).toHaveLength(2);
    expect(kelompok.totalBox).toBe(pertama.totalBox);
  });

  it("menandai bukti tanpa mengubah isi pesan, juga bila bertumpuk", () => {
    const potongan = potongKutipan(detail.kutipan.teksAsli, detail.kutipan.bukti);
    expect(potongan.map((p) => p.teks).join("")).toBe(detail.kutipan.teksAsli);
    expect(potongan.filter((p) => p.sorot).map((p) => p.teks)).toEqual(detail.kutipan.bukti);
    expect(potongKutipan("paket a 20 box", ["a 20", "20 box", "tidak ada"]).map((p) => p.teks).join(""))
      .toBe("paket a 20 box");
  });
});
